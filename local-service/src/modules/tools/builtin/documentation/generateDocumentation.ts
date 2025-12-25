/**
 * 生成文档工具
 * 根据项目结构、代码内容生成README、API文档等
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { getOllamaClient, ChatRequest, ChatMessage } from '../../../llm/ollama';
import { logger } from '../../../observability/logger';

/**
 * 生成文档工具定义
 */
export const generateDocumentationTool: ToolDefinition = {
  name: 'generate_documentation',
  description: '生成文档。根据项目结构、代码内容生成README、API文档等。',
  category: ToolCategory.DOCUMENTATION,
  architecture: ToolArchitecture.LLM_DRIVEN,
  promptFile: 'prompts/tools/generate_documentation.txt',
  parameters: {
    type: 'object',
    properties: {
      docType: {
        type: 'string',
        enum: ['readme', 'api', 'architecture', 'changelog', 'all'],
        description: '文档类型：readme（README）、api（API文档）、architecture（架构文档）、changelog（变更日志）、all（全部）',
        default: 'readme'
      },
      outputPath: {
        type: 'string',
        description: '输出路径（可选，默认根据docType自动确定）'
      },
      template: {
        type: 'string',
        description: '文档模板（可选，使用默认模板）'
      },
      includeExamples: {
        type: 'boolean',
        description: '是否包含代码示例',
        default: true
      }
    },
    required: ['docType']
  },
  permissions: [
    {
      type: 'read',
      resource: 'file:**'
    },
    {
      type: 'write',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { docType, outputPath, template, includeExamples = true } = params;

    try {
      // 读取项目基本信息
      const pkgPath = path.join(context.workspaceRoot, 'package.json');
      let projectInfo = '';
      
      try {
        const pkgContent = await fs.readFile(pkgPath, 'utf-8');
        const pkg = JSON.parse(pkgContent);
        projectInfo = `项目名称：${pkg.name || '未设置'}\n项目版本：${pkg.version || '未设置'}\n项目描述：${pkg.description || '未设置'}\n`;
        if (pkg.scripts) {
          projectInfo += `可用脚本：${Object.keys(pkg.scripts).join(', ')}\n`;
        }
      } catch {
        projectInfo = '项目信息：无法读取package.json\n';
      }

      // 读取项目结构（简化版）
      const { analyzeProjectStructureTool } = await import('../project/analyzeProjectStructure');
      const structureResult = await analyzeProjectStructureTool.handler(
        { includeFiles: true, includeStats: true, maxDepth: 3 },
        context
      );

      const projectStructure = structureResult.success
        ? JSON.stringify(structureResult.data, null, 2)
        : '无法获取项目结构';

      // 读取关键文件（README、主要代码文件）
      const keyFiles: Array<{ path: string; content: string }> = [];
      const keyFilePaths = [
        'README.md', 'README.txt',
        'src/main.ts', 'src/index.ts', 'src/app.ts',
        'main.py', 'app.py', 'index.py'
      ];

      for (const filePath of keyFilePaths) {
        try {
          const absolutePath = path.join(context.workspaceRoot, filePath);
          const content = await fs.readFile(absolutePath, 'utf-8');
          keyFiles.push({
            path: filePath,
            content: content.length > 2000 ? content.slice(0, 2000) + '\n... (已截断)' : content
          });
        } catch {
          // 文件不存在，继续
        }
      }

      const keyFilesContent = keyFiles.map(f => `\n### ${f.path}\n\`\`\`\n${f.content}\n\`\`\``).join('\n');

      // 构建提示词
      const prompt = `请根据以下项目信息生成${docType}文档。

项目信息：
${projectInfo}

项目结构：
${projectStructure}

关键文件内容：
${keyFilesContent}

文档要求：
- 文档类型：${docType}
- 包含代码示例：${includeExamples}
- 模板：${template || '默认模板'}

请生成完整的文档内容，要求：
1. 结构清晰，层次分明
2. 内容准确，基于实际项目信息
3. 语言简洁，易于理解
4. 如果包含代码示例，确保示例正确且相关
5. 遵循常见的${docType}文档格式和规范

请直接输出文档内容，不要包含额外的说明文字。`;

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
        traceId: context.traceId || `generate-documentation-${Date.now()}`
      };

      logger.info('local-service.tools', 'generateDocumentation.start', '开始生成文档', {
        docType,
        traceId: chatRequest.traceId
      });

      const response = await ollamaClient.chat(chatRequest);
      const documentation = response.message || '';

      // 确定输出路径
      let finalOutputPath = outputPath;
      if (!finalOutputPath) {
        const docTypeMap: Record<string, string> = {
          readme: 'README.md',
          api: 'docs/API.md',
          architecture: 'docs/ARCHITECTURE.md',
          changelog: 'CHANGELOG.md'
        };
        finalOutputPath = docTypeMap[docType] || `docs/${docType.toUpperCase()}.md`;
      }

      // 如果outputPath是相对路径，解析为绝对路径
      if (!path.isAbsolute(finalOutputPath)) {
        finalOutputPath = path.resolve(context.workspaceRoot, finalOutputPath);
      }

      // 确保输出目录存在
      const outputDir = path.dirname(finalOutputPath);
      await fs.mkdir(outputDir, { recursive: true });

      // 写入文档（可选，这里只返回内容，不实际写入）
      // 如果需要实际写入，可以添加writeFile调用

      const duration = Date.now() - startTime;

      logger.info('local-service.tools', 'generateDocumentation.completed', '文档生成完成', {
        docType,
        outputPath: finalOutputPath,
        length: documentation.length,
        duration,
        traceId: chatRequest.traceId
      });

      return {
        success: true,
        data: {
          docType,
          content: documentation,
          outputPath: path.relative(context.workspaceRoot, finalOutputPath).replace(/\\/g, '/'),
          length: documentation.length
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'generateDocumentation.error', '文档生成失败', {
        docType,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to generate documentation: ${error.message}`
      };
    }
  }
};

