/**
 * 读取文件概要工具
 * 使用LLM生成文件概要
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';
import { getOllamaClient, ChatRequest, ChatMessage } from '../../../llm/ollama';
import { logger } from '../../../observability/logger';

/**
 * 读取文件概要工具定义
 */
export const readFileSummaryTool: ToolDefinition = {
  name: 'read_file_summary',
  description: '读取文件概要。快速了解代码或文档的主要内容，无需读取完整文件。使用LLM生成简洁的概要。',
  category: ToolCategory.CODE_ANALYSIS,
  architecture: ToolArchitecture.LLM_DRIVEN,
  promptFile: 'prompts/tools/read_file_summary.txt',
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: '文件路径（相对路径，相对于工作区根目录）'
      },
      summaryType: {
        type: 'string',
        enum: ['code', 'documentation', 'config', 'auto'],
        description: '概要类型：code（代码概要）、documentation（文档概要）、config（配置概要）、auto（自动检测）',
        default: 'auto'
      },
      maxLength: {
        type: 'number',
        description: '最大概要长度（字符数，可选，默认500）',
        default: 500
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
    const { filePath, summaryType = 'auto', maxLength = 500 } = params;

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

      // 检测文件类型（如果auto）
      let detectedType = summaryType;
      if (summaryType === 'auto') {
        const ext = path.extname(filePath).toLowerCase();
        const codeExts = ['.ts', '.js', '.py', '.java', '.go', '.rs', '.cpp', '.c', '.cs'];
        const docExts = ['.md', '.mdx', '.txt', '.rst', '.adoc'];
        const configExts = ['.json', '.yaml', '.yml', '.toml', '.ini', '.conf', '.config'];

        if (codeExts.includes(ext)) {
          detectedType = 'code';
        } else if (docExts.includes(ext)) {
          detectedType = 'documentation';
        } else if (configExts.includes(ext)) {
          detectedType = 'config';
        } else {
          detectedType = 'code'; // 默认
        }
      }

      // 构建提示词
      const promptTemplate = `请分析以下文件，生成一个简洁的概要。

文件路径：${filePath}

文件类型：${detectedType}

文件内容：
\`\`\`
${content.length > 10000 ? content.slice(0, 10000) + '\n... (文件内容较长，已截断)' : content}
\`\`\`

请根据文件类型生成相应的概要：

**代码文件概要应包含：**
- 文件的主要功能和用途
- 关键类、函数或模块
- 主要依赖关系
- 代码风格和技术栈

**文档文件概要应包含：**
- 文档的主题和主要内容
- 关键章节或要点
- 文档的目的和受众

**配置文件概要应包含：**
- 配置的主要用途
- 关键配置项
- 配置的影响范围

**要求：**
1. 概要长度控制在 ${maxLength} 字符以内
2. 使用简洁明了的语言
3. 突出关键信息
4. 如果是代码文件，避免列出所有函数，只列出重要的

请直接输出概要内容，不要包含额外的说明文字。`;

      // 调用LLM
      const ollamaClient = getOllamaClient();
      const messages: ChatMessage[] = [
        {
          role: 'user',
          content: promptTemplate
        }
      ];

      const chatRequest: ChatRequest = {
        messages,
        stream: false,
        traceId: context.traceId || `read-file-summary-${Date.now()}`
      };

      logger.info('local-service.tools', 'readFileSummary.start', '开始生成文件概要', {
        filePath,
        summaryType: detectedType,
        traceId: chatRequest.traceId
      });

      const response = await ollamaClient.chat(chatRequest);
      const summary = response.message || '';

      const duration = Date.now() - startTime;

      logger.info('local-service.tools', 'readFileSummary.completed', '文件概要生成完成', {
        filePath,
        summaryLength: summary.length,
        duration,
        traceId: chatRequest.traceId
      });

      return {
        success: true,
        data: {
          filePath,
          summaryType: detectedType,
          summary,
          originalLength: content.length,
          summaryLength: summary.length
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'readFileSummary.error', '文件概要生成失败', {
        filePath,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to generate file summary: ${error.message}`
      };
    }
  }
};

