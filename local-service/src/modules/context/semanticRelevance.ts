/**
 * 语义关联分析器
 * 判断当前消息与历史对话的关联度，确定关联轮数
 */

import { logger } from '../observability/logger';
import { ollamaClient } from '../llm/ollama';

export interface RelevanceResult {
  relevance: number;        // 关联度 0-1
  rounds: number;           // 关联轮数（1/2/3）
  needsPreviousTopic: boolean; // 是否需要上一轮 Topic 的信息
}

/**
 * 语义关联分析器
 */
export class SemanticRelevanceAnalyzer {
  /**
   * 分析当前消息与历史对话的关联度
   */
  async analyzeRelevance(
    currentMessage: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    traceId: string
  ): Promise<RelevanceResult> {
    if (history.length === 0) {
      // 没有历史，可能需要上一轮 Topic
      return {
        relevance: 0,
        rounds: 0,
        needsPreviousTopic: true
      };
    }
    
    // 构建历史对话文本（最近 6 轮，即 12 条消息）
    const recentHistory = history.slice(-12);
    const historyText = recentHistory.map((msg, idx) => {
      const round = Math.floor(idx / 2) + 1;
      const role = msg.role === 'user' ? '用户' : 'AI';
      return `第${round}轮 - ${role}: ${msg.content}`;
    }).join('\n\n');
    
    // 使用 LLM 判断关联度
    const prompt = `请分析当前用户消息与历史对话的关联度。

当前用户消息：
${currentMessage}

历史对话（最近6轮）：
${historyText}

请判断：
1. 关联度（0-1之间的小数，1表示高度相关，0表示无关）
2. 需要关联多少轮历史对话（1/2/3，0表示不需要）
3. 是否需要上一轮 Topic 的信息（true/false）

只返回 JSON 格式：
{
  "relevance": 0.85,
  "rounds": 2,
  "needsPreviousTopic": false
}

只返回 JSON，不要其他文字。`;

    try {
      const response = await ollamaClient.chat({
        messages: [
          { role: 'system', content: '你是一个对话关联度分析助手，负责判断消息之间的关联性。' },
          { role: 'user', content: prompt }
        ],
        stream: false,
        traceId: `relevance-${traceId}`
      });
      
      // 解析 JSON
      let result: RelevanceResult;
      try {
        const jsonMatch = response.message.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          result = {
            relevance: Math.max(0, Math.min(1, parsed.relevance || 0)),
            rounds: Math.max(0, Math.min(3, Math.round(parsed.rounds || 0))),
            needsPreviousTopic: parsed.needsPreviousTopic === true
          };
        } else {
          throw new Error('No JSON found in response');
        }
      } catch (e) {
        // 如果解析失败，使用规则匹配作为降级
        logger.warn('context.relevance', 'relevance.parse.failed', '关联度分析 JSON 解析失败，使用规则匹配', {
          traceId,
          response: response.message.substring(0, 200)
        });
        result = this.fallbackRelevanceAnalysis(currentMessage, history);
      }
      
      logger.info('context.relevance', 'relevance.analyzed', '语义关联分析完成', {
        traceId,
        relevance: result.relevance,
        rounds: result.rounds,
        needsPreviousTopic: result.needsPreviousTopic,
        historyLength: history.length
      });
      
      return result;
    } catch (error: any) {
      logger.error('context.relevance', 'relevance.analysis.failed', '语义关联分析失败', {
        traceId,
        error: error.message
      });
      
      // 降级到规则匹配
      return this.fallbackRelevanceAnalysis(currentMessage, history);
    }
  }
  
  /**
   * 降级方案：规则匹配
   */
  private fallbackRelevanceAnalysis(
    currentMessage: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>
  ): RelevanceResult {
    const message = currentMessage.toLowerCase();
    
    // 延续性指令关键词
    const continuationKeywords = [
      '添加', '修改', '优化', '删除', '修复', '完善',
      'add', 'modify', 'update', 'optimize', 'delete', 'fix', 'improve'
    ];
    
    const isContinuation = continuationKeywords.some(kw => message.includes(kw));
    
    // 代词引用
    const pronounKeywords = ['它', '这个', '该', '上述', '上面', 'it', 'this', 'that', 'above'];
    const hasPronoun = pronounKeywords.some(pronoun => message.includes(pronoun));
    
    if (isContinuation || hasPronoun) {
      // 高度相关，关联前 2-3 轮
      return {
        relevance: 0.8,
        rounds: history.length >= 4 ? 2 : 1,
        needsPreviousTopic: history.length < 2
      };
    }
    
    // 检查是否有共同的文件/功能提及
    const recentHistoryText = history.slice(-6).map(m => m.content).join(' ');
    const filePattern = /([a-zA-Z0-9_\-/\\]+\.(py|js|ts|java|go|rs|cpp|c|h|hpp|cs|php|rb|swift|kt|scala|clj|sh|bat|ps1|yml|yaml|json|xml|html|css|md|txt))/g;
    const historyFiles = new Set(Array.from(recentHistoryText.matchAll(filePattern)).map(m => m[1]));
    const messageFiles = new Set(Array.from(currentMessage.matchAll(filePattern)).map(m => m[1]));
    
    const commonFiles = Array.from(historyFiles).filter(f => messageFiles.has(f));
    if (commonFiles.length > 0) {
      // 有共同文件，中度相关
      return {
        relevance: 0.6,
        rounds: 1,
        needsPreviousTopic: false
      };
    }
    
    // 默认：低相关或无关
    return {
      relevance: 0.3,
      rounds: 0,
      needsPreviousTopic: history.length === 0
    };
  }
}

/**
 * 全局语义关联分析器实例
 */
export const semanticRelevanceAnalyzer = new SemanticRelevanceAnalyzer();

