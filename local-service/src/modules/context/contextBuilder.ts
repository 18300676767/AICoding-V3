/**
 * 上下文构建器
 * 根据关联度构建包含历史对话的上下文
 */

import { logger } from '../observability/logger';
import { Topic, TopicSummary } from './topicManager';
import { RelevanceResult } from './semanticRelevance';

export interface ConversationContext {
  contextText: string;
  previousTopicSummary?: TopicSummary;
  previousTopicLastMessage?: { user: string; assistant: string };
  currentTopicHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
}

/**
 * 上下文构建器
 */
export class ContextBuilder {
  /**
   * 构建对话上下文
   */
  buildContext(
    currentMessage: string,
    currentTopic: Topic | null,
    relevance: RelevanceResult,
    previousTopicSummary?: TopicSummary | null
  ): ConversationContext {
    let contextText = '';
    const currentTopicHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    
    // 1. 如果有上一轮 Topic 的摘要，先添加
    if (previousTopicSummary) {
      contextText += '## 上一轮对话摘要\n\n';
      contextText += `**核心问题**：${previousTopicSummary.coreQuestion}\n\n`;
      
      if (previousTopicSummary.completedActions.length > 0) {
        contextText += `**已完成**：\n`;
        previousTopicSummary.completedActions.forEach((action, idx) => {
          contextText += `${idx + 1}. ${action}\n`;
        });
        contextText += '\n';
      }
      
      if (previousTopicSummary.unresolvedIssues.length > 0) {
        contextText += `**未解决**：\n`;
        previousTopicSummary.unresolvedIssues.forEach((issue, idx) => {
          contextText += `${idx + 1}. ${issue}\n`;
        });
        contextText += '\n';
      }
      
      contextText += '\n';
    }
    
    // 2. 如果有上一轮 Topic 的最后一条对话
    if (previousTopicSummary?.lastMessage) {
      contextText += '## 上一轮最后一条对话\n\n';
      contextText += `**用户**：${previousTopicSummary.lastMessage.user}\n\n`;
      contextText += `**AI**：${previousTopicSummary.lastMessage.assistant}\n\n`;
      contextText += '\n';
    }
    
    // 3. 构建当前 Topic 的历史对话
    if (currentTopic && relevance.rounds > 0) {
      const recentMessages = currentTopic.messages.slice(-relevance.rounds * 2);
      
      if (recentMessages.length > 0) {
        contextText += '## 当前对话历史（相关轮次）\n\n';
        
        let round = 1;
        for (let i = 0; i < recentMessages.length; i += 2) {
          const userMsg = recentMessages[i];
          const assistantMsg = recentMessages[i + 1];
          
          if (userMsg && userMsg.role === 'user') {
            contextText += `### 第${round}轮\n\n`;
            contextText += `**用户**：${userMsg.content}\n\n`;
            
            if (assistantMsg && assistantMsg.role === 'assistant') {
              contextText += `**AI**：${assistantMsg.content}\n\n`;
            }
            
            contextText += '\n';
            round++;
            
            // 保存到历史数组
            currentTopicHistory.push({
              role: 'user',
              content: userMsg.content
            });
            if (assistantMsg) {
              currentTopicHistory.push({
                role: 'assistant',
                content: assistantMsg.content
              });
            }
          }
        }
      }
    }
    
    // 4. 如果当前 Topic 历史不足，且需要上一轮 Topic 信息
    if (relevance.needsPreviousTopic && (!currentTopic || currentTopic.messages.length < 2)) {
      if (!previousTopicSummary) {
        contextText += '## 提示\n\n';
        contextText += '当前对话历史不足，建议参考上一轮对话摘要或使用工具探索项目。\n\n';
      }
    }
    
    logger.info('context.builder', 'context.built', '上下文构建完成', {
      hasPreviousTopic: !!previousTopicSummary,
      currentTopicRounds: relevance.rounds,
      contextLength: contextText.length,
      historyCount: currentTopicHistory.length
    });
    
    return {
      contextText,
      previousTopicSummary: previousTopicSummary || undefined,
      previousTopicLastMessage: previousTopicSummary?.lastMessage,
      currentTopicHistory
    };
  }
}

/**
 * 全局上下文构建器实例
 */
export const contextBuilder = new ContextBuilder();

