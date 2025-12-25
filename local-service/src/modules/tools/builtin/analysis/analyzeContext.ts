/**
 * 上下文理解工具
 * 分析对话上下文，提取关键信息
 */

import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { getOllamaClient, ChatRequest, ChatMessage } from '../../../llm/ollama';
import { logger } from '../../../observability/logger';

/**
 * 上下文理解结果
 */
interface ContextUnderstanding {
  currentTopic: string;
  keyDecisions: Array<{
    decision: string;
    reason: string;
    timestamp?: string;
  }>;
  focusAreas: {
    files: string[];
    features: string[];
    issues: string[];
  };
  conversationFlow: string[];
  summary: string;
}

/**
 * 上下文理解工具定义
 */
export const analyzeContextTool: ToolDefinition = {
  name: 'analyze_context',
  description: '分析对话上下文，提取关键信息（话题、决策、关注点等）。用于理解当前对话的主题和上下文。',
  category: ToolCategory.CODE_UNDERSTANDING,
  architecture: ToolArchitecture.LLM_DRIVEN,
  promptFile: 'prompts/tools/analyze_context.txt',
  parameters: {
    type: 'object',
    properties: {
      conversationHistory: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            role: {
              type: 'string',
              enum: ['user', 'assistant'],
              description: '角色'
            },
            content: {
              type: 'string',
              description: '内容'
            }
          }
        } as any,
        description: '对话历史（可选，如果不提供则使用当前会话历史）'
      },
      analysisType: {
        type: 'string',
        enum: ['topic', 'decisions', 'focus', 'all'],
        description: '分析类型：topic（话题）、decisions（决策）、focus（关注点）、all（全部）'
      }
    },
    required: []
  },
  permissions: [],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { conversationHistory = [], analysisType = 'all' } = params;

    try {
      // 如果没有提供对话历史，返回空结果
      if (!Array.isArray(conversationHistory) || conversationHistory.length === 0) {
        return {
          success: true,
          data: {
            currentTopic: '',
            keyDecisions: [],
            focusAreas: {
              files: [],
              features: [],
              issues: []
            },
            conversationFlow: [],
            summary: '无对话历史'
          },
          metadata: {
            duration: Date.now() - startTime
          }
        };
      }

      // 构建对话历史文本
      const historyText = conversationHistory
        .map((msg: any, index: number) => {
          const role = msg.role === 'user' ? '用户' : '助手';
          return `${index + 1}. [${role}]: ${msg.content}`;
        })
        .join('\n');

      // 构建提示词
      const prompt = `请分析以下对话历史，提取关键信息（话题、决策、关注点等）。

对话历史：
${historyText}

分析类型：${analysisType}

请根据分析类型提取以下信息：

**话题分析（topic）：**
- 当前对话的主要话题
- 话题的演变过程
- 关键讨论点

**决策分析（decisions）：**
- 用户做出的关键决策
- 决策的原因和依据
- 决策的影响范围

**关注点分析（focus）：**
- 用户当前关注的文件或模块
- 用户关注的功能或特性
- 用户关注的问题或挑战

**综合分析（all）：**
- 以上所有信息

请以JSON格式返回分析结果，包含以下字段：
- currentTopic: 当前话题（字符串）
- keyDecisions: 关键决策列表（数组，每个决策包含decision、reason、timestamp）
- focusAreas: 关注领域（对象，包含files、features、issues数组）
- conversationFlow: 对话流程（数组，简要描述对话的演变）
- summary: 对话摘要（字符串，200字符以内）

请直接输出JSON结果，不要包含任何解释性文字或代码块标记外的其他内容。`;

      // 调用LLM
      const ollamaClient = getOllamaClient();
      const messages: ChatMessage[] = [
        {
          role: 'user',
          content: prompt
        }
      ];

      const chatRequest: ChatRequest = {
        messages,
        stream: false,
        traceId: context.traceId || `analyze-context-${Date.now()}`
      };

      logger.info('local-service.tools', 'analyzeContext.start', '开始上下文分析', {
        historyLength: conversationHistory.length,
        analysisType,
        traceId: chatRequest.traceId
      });

      const response = await ollamaClient.chat(chatRequest);
      const llmResponse = response.message || '';

      // 尝试解析JSON响应
      let understanding: ContextUnderstanding;
      try {
        // 尝试从代码块中提取JSON
        const jsonMatch = llmResponse.match(/```json\s*([\s\S]*?)\s*```/) ||
                         llmResponse.match(/```\s*([\s\S]*?)\s*```/);
        const jsonText = jsonMatch ? jsonMatch[1] : llmResponse;
        understanding = JSON.parse(jsonText.trim());
      } catch (parseError) {
        logger.warn('local-service.tools', 'analyzeContext.parseFailed', 'JSON解析失败，使用文本解析', {
          error: (parseError as Error).message
        });

        // 简单的文本解析（fallback）
        const lastUserMessage = conversationHistory
          .filter((m: any) => m.role === 'user')
          .pop();
        understanding = {
          currentTopic: lastUserMessage?.content?.substring(0, 100) || '未知',
          keyDecisions: [],
          focusAreas: {
            files: [],
            features: [],
            issues: []
          },
          conversationFlow: conversationHistory.map((m: any, i: number) => 
            `${i + 1}. ${m.role}: ${m.content.substring(0, 50)}...`
          ),
          summary: llmResponse.substring(0, Math.min(llmResponse.length, 200))
        };
      }

      const duration = Date.now() - startTime;

      logger.info('local-service.tools', 'analyzeContext.completed', '上下文分析完成', {
        historyLength: conversationHistory.length,
        duration,
        traceId: chatRequest.traceId
      });

      return {
        success: true,
        data: understanding,
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'analyzeContext.error', '上下文分析失败', {
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to analyze context: ${error.message}`
      };
    }
  }
};

