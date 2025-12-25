/**
 * 基于 LLM 的意图识别器
 * 使用 LLM 能力动态识别用户意图，而非硬编码关键词
 */

import { IntentType, IntentResult } from './intentDetector';
import { OllamaClient, getOllamaClient, ChatMessage } from '../llm/ollama';
import { logger } from '../observability/logger';
import { UserProfile } from '../user/profile';

export class LLMIntentDetector {
  private ollamaClient: OllamaClient;
  
  constructor() {
    this.ollamaClient = getOllamaClient();
  }
  
  /**
   * 使用 LLM 识别用户意图
   */
  async detect(
    message: string,
    context?: {
      workspaceRoot?: string;
      userProfile?: UserProfile;
      conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
    }
  ): Promise<IntentResult> {
    if (!message || typeof message !== 'string') {
      return {
        type: IntentType.OTHER,
        confidence: 0,
        reason: '消息为空或格式不正确'
      };
    }
    
    // 构建意图识别提示词
    const prompt = this.buildIntentDetectionPrompt(message, context);
    
    try {
      const messages: ChatMessage[] = [
        {
          role: 'user',
          content: prompt
        }
      ];
      
      const response = await this.ollamaClient.chat({
        messages,
        stream: false,
        traceId: `intent-${Date.now()}`
      });
      
      // 解析 LLM 响应
      return this.parseIntentResponse(response.message || '', message);
    } catch (error: any) {
      logger.error('intent.llm', 'intent.detection.failed', error.message || 'Unknown error', {
        error: error.message,
        stack: error.stack
      });
      
      // 降级到默认意图
      return {
        type: IntentType.OTHER,
        confidence: 0.3,
        reason: `LLM 意图识别失败: ${error.message}`
      };
    }
  }
  
  /**
   * 构建意图识别提示词
   */
  private buildIntentDetectionPrompt(
    message: string,
    context?: {
      workspaceRoot?: string;
      userProfile?: UserProfile;
      conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
    }
  ): string {
    const parts: string[] = [];
    
    parts.push(`你是一个专业的意图识别助手。请分析用户消息，识别其真实意图。

## 意图类型定义
- QUERY: 查询信息（询问项目信息、文件数量、路径、技术栈、功能等）
- ANALYZE: 分析问题（代码审查、问题诊断、架构分析、性能分析等）
- GENERATE: 生成代码（创建新文件、添加功能、实现需求等）
- MODIFY: 修改代码（修改现有文件、重构、优化、修复等）
- OTHER: 其他（寒暄、闲聊、无法明确分类等）

## 用户消息
"${message}"

## 分析要求
1. 仔细分析用户消息的真实意图，不要被表面词汇误导
2. 考虑上下文和隐含需求
3. 对于模糊的查询（如"项目功能有哪些"），应识别为 QUERY，并理解需要主动探索项目
4. 对于"review"、"分析"等词，需要判断是查询信息还是分析问题
5. 考虑用户可能的真实需求，而不仅仅是字面意思

## 输出格式（JSON）
{
  "type": "QUERY|ANALYZE|GENERATE|MODIFY|OTHER",
  "confidence": 0.0-1.0,
  "reason": "判断理由（中文）",
  "requiresExploration": true/false,  // 是否需要主动探索（如查询项目信息）
  "suggestedTools": ["tool1", "tool2"],  // 建议使用的工具
  "methodology": "PDCA|5W2H|Agile|custom"  // 建议使用的方法论
}

请直接输出 JSON，不要包含任何解释性文字。`);
    
    // 添加上下文信息
    if (context?.userProfile) {
      parts.push(`\n## 用户画像
${this.formatUserProfile(context.userProfile)}`);
    }
    
    if (context?.conversationHistory && context.conversationHistory.length > 0) {
      parts.push(`\n## 对话历史
${context.conversationHistory.slice(-3).map(h => `${h.role}: ${h.content}`).join('\n')}`);
    }
    
    return parts.join('\n\n');
  }
  
  /**
   * 格式化用户画像为提示词
   */
  private formatUserProfile(profile: UserProfile): string {
    const parts: string[] = [];
    
    if (profile.personality) {
      parts.push(`- 沟通风格: ${profile.personality.communicationStyle}`);
      parts.push(`- 问题解决方式: ${profile.personality.problemSolvingApproach}`);
    }
    
    if (profile.behavior?.preferredMethodology) {
      parts.push(`- 偏好方法论: ${profile.behavior.preferredMethodology}`);
    }
    
    if (profile.preferences) {
      parts.push(`- 回答偏好: ${profile.preferences.responseLength}, ${profile.preferences.explanationDepth}`);
    }
    
    return parts.join('\n');
  }
  
  /**
   * 解析 LLM 响应
   */
  private parseIntentResponse(llmResponse: string, originalMessage: string): IntentResult {
    try {
      // 尝试提取 JSON
      const jsonMatch = llmResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        
        // 验证意图类型
        const validTypes = Object.values(IntentType);
        const intentType = validTypes.includes(parsed.type) 
          ? parsed.type 
          : IntentType.OTHER;
        
        return {
          type: intentType,
          confidence: Math.max(0, Math.min(1, parsed.confidence || 0.5)),
          reason: parsed.reason || 'LLM 识别',
          // 扩展信息（用于任务链构建）
          requiresExploration: parsed.requiresExploration || false,
          suggestedTools: parsed.suggestedTools || [],
          methodology: parsed.methodology
        } as IntentResult & {
          requiresExploration?: boolean;
          suggestedTools?: string[];
          methodology?: string;
        };
      }
    } catch (error: any) {
      logger.warn('intent.llm', 'intent.parse.failed', '解析 LLM 响应失败', {
        error: error.message,
        response: llmResponse
      });
    }
    
    // 降级处理：基于关键词的简单判断
    const lowerMessage = originalMessage.toLowerCase();
    if (lowerMessage.includes('review') || lowerMessage.includes('分析') || lowerMessage.includes('检查')) {
      return {
        type: IntentType.ANALYZE,
        confidence: 0.6,
        reason: '降级：基于关键词判断'
      };
    }
    
    if (lowerMessage.includes('功能') || lowerMessage.includes('有哪些') || lowerMessage.includes('what')) {
      return {
        type: IntentType.QUERY,
        confidence: 0.6,
        reason: '降级：基于关键词判断',
        requiresExploration: true
      } as IntentResult & { requiresExploration?: boolean };
    }
    
    return {
      type: IntentType.OTHER,
      confidence: 0.3,
      reason: '无法识别，使用默认类型'
    };
  }
}

export const llmIntentDetector = new LLMIntentDetector();

