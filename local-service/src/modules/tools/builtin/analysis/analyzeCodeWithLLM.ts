/**
 * LLM 深度代码理解工具
 * 使用 LLM 分析代码的设计意图、架构模式、潜在问题等
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';
import { getOllamaClient, ChatRequest, ChatMessage } from '../../../llm/ollama';
import { logger } from '../../../observability/logger';

/**
 * LLM 代码分析结果
 */
interface LLMCodeAnalysis {
  purpose: string;              // 代码目的
  architecture?: string;         // 架构模式
  designPatterns?: string[];    // 设计模式
  keyComponents?: string[];     // 关键组件
  potentialIssues?: string[];    // 潜在问题
  improvementSuggestions?: string[]; // 改进建议
  extensionPoints?: string[];    // 扩展点
}

/**
 * LLM 深度代码理解工具定义
 */
export const analyzeCodeWithLLMTool: ToolDefinition = {
  name: 'analyze_code_with_llm',
  description: '使用 LLM 深度阅读和理解代码。分析代码的设计意图、架构模式、潜在问题、代码质量等。适用于需要深入理解代码语义、设计意图、识别优化机会、理解复杂代码逻辑的场景。注意：此工具会调用 LLM，可能较慢，但能提供最深入的理解。',
  category: ToolCategory.CODE_ANALYSIS,
  architecture: ToolArchitecture.LLM_DRIVEN,
  promptFile: 'tools/analyze_code_with_llm.yaml',
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: '要分析的文件路径（相对路径）'
      },
      analysisType: {
        type: 'string',
        description: '分析类型：purpose（目的）、architecture（架构）、issues（问题）、all（全部）',
        enum: ['purpose', 'architecture', 'issues', 'all'],
        default: 'all'
      },
      includeContext: {
        type: 'boolean',
        description: '是否包含项目上下文（可选，默认 true）',
        default: true
      }
    },
    required: ['filePath']
  },
  permissions: [
    {
      type: 'read',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { filePath, analysisType = 'all', includeContext = true } = params;

    try {
      // 验证路径
      const pathValidation = validateWorkspacePath(filePath, context.workspaceRoot);
      if (!pathValidation.valid) {
        return {
          success: false,
          error: pathValidation.reason
        };
      }

      // 读取文件
      const absolutePath = path.resolve(context.workspaceRoot, filePath);
      const content = await fs.readFile(absolutePath, 'utf-8');

      // 构建分析提示词
      let prompt = `请深度分析以下代码：\n\n`;
      prompt += `文件路径：${filePath}\n\n`;
      prompt += `代码内容：\n\`\`\`\n${content}\n\`\`\`\n\n`;

      if (analysisType === 'purpose' || analysisType === 'all') {
        prompt += `1. 代码的主要目的和功能是什么？\n`;
      }
      if (analysisType === 'architecture' || analysisType === 'all') {
        prompt += `2. 使用了什么架构模式和设计模式？\n`;
        prompt += `3. 代码的关键组件有哪些？\n`;
      }
      if (analysisType === 'issues' || analysisType === 'all') {
        prompt += `4. 代码中是否存在潜在问题、bug 或改进空间？\n`;
        prompt += `5. 有哪些改进建议？\n`;
      }
      if (analysisType === 'all') {
        prompt += `6. 代码有哪些可能的扩展点？\n`;
      }

      prompt += `\n请以 JSON 格式返回分析结果，包含以下字段：\n`;
      prompt += `- purpose: 代码目的（字符串）\n`;
      if (analysisType === 'architecture' || analysisType === 'all') {
        prompt += `- architecture: 架构模式（字符串，可选）\n`;
        prompt += `- designPatterns: 设计模式列表（字符串数组，可选）\n`;
        prompt += `- keyComponents: 关键组件列表（字符串数组，可选）\n`;
      }
      if (analysisType === 'issues' || analysisType === 'all') {
        prompt += `- potentialIssues: 潜在问题列表（字符串数组，可选）\n`;
        prompt += `- improvementSuggestions: 改进建议列表（字符串数组，可选）\n`;
      }
      if (analysisType === 'all') {
        prompt += `- extensionPoints: 扩展点列表（字符串数组，可选）\n`;
      }

      // 调用 LLM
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
        traceId: context.traceId || `analyze-${Date.now()}`
      };

      logger.info('local-service.tools', 'analyzeCodeWithLLM.start', '开始 LLM 代码分析', {
        filePath,
        analysisType,
        traceId: chatRequest.traceId
      });

      const response = await ollamaClient.chat(chatRequest);
      const llmResponse = response.message || '';

      // 尝试解析 JSON 响应
      let analysis: LLMCodeAnalysis;
      try {
        // 尝试从代码块中提取 JSON
        const jsonMatch = llmResponse.match(/```json\s*([\s\S]*?)\s*```/) || 
                         llmResponse.match(/```\s*([\s\S]*?)\s*```/);
        const jsonText = jsonMatch ? jsonMatch[1] : llmResponse;
        analysis = JSON.parse(jsonText.trim());
      } catch (parseError) {
        // 如果解析失败，尝试从文本中提取信息
        logger.warn('local-service.tools', 'analyzeCodeWithLLM.parseFailed', 'JSON 解析失败，使用文本解析', {
          error: (parseError as Error).message
        });
        
        // 简单的文本解析（fallback）
        analysis = {
          purpose: llmResponse.substring(0, 200),
          potentialIssues: [],
          improvementSuggestions: []
        };
      }

      const duration = Date.now() - startTime;

      logger.info('local-service.tools', 'analyzeCodeWithLLM.completed', 'LLM 代码分析完成', {
        filePath,
        duration,
        traceId: chatRequest.traceId
      });

      return {
        success: true,
        data: {
          file: filePath,
          analysis,
          rawResponse: llmResponse // 保留原始响应以便调试
        },
        metadata: {
          duration,
          analysisType
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'analyzeCodeWithLLM.error', 'LLM 代码分析失败', {
        filePath,
        error: error.message
      });
      
      return {
        success: false,
        error: `Failed to analyze code with LLM: ${error.message}`
      };
    }
  }
};

