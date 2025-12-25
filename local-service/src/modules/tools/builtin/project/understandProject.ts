/**
 * 项目理解工具
 * 使用LLM深度理解项目架构、风格、技术栈等
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { getOllamaClient, ChatRequest, ChatMessage } from '../../../llm/ollama';
import { logger } from '../../../observability/logger';

/**
 * 项目理解结果
 */
interface ProjectUnderstanding {
  projectType: string;
  architecture: string;
  techStack: {
    language: string;
    frameworks: string[];
    libraries: string[];
    buildTools: string[];
    testFramework?: string;
  };
  codeStyle: {
    namingConvention: string;
    organization: string;
    commentStyle: string;
    designPatterns: string[];
  };
  dependencies: {
    modules: string[];
    external: string[];
    coupling: string;
  };
  characteristics: {
    complexity: 'simple' | 'medium' | 'complex';
    maturity: 'prototype' | 'development' | 'production';
    teamSize: 'solo' | 'small' | 'medium' | 'large';
    domain: string;
  };
  summary: string;
}

/**
 * 读取关键文件内容
 */
async function readKeyFiles(workspaceRoot: string, maxFiles: number = 10): Promise<Array<{ path: string; content: string }>> {
  const keyFiles: string[] = [];
  const keyPatterns = [
    'package.json', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml',
    'requirements.txt', 'pyproject.toml', 'Pipfile',
    'tsconfig.json', 'jsconfig.json',
    'README.md', 'README.txt',
    'main.py', 'app.py', 'index.js', 'index.ts', 'main.js', 'main.ts',
    'src/main.ts', 'src/index.ts', 'src/app.ts',
    'src/main.py', 'src/app.py'
  ];

  // 查找关键文件
  for (const pattern of keyPatterns) {
    if (keyFiles.length >= maxFiles) break;
    
    const filePath = path.join(workspaceRoot, pattern);
    try {
      const stats = await fs.stat(filePath);
      if (stats.isFile()) {
        keyFiles.push(pattern);
      }
    } catch {
      // 文件不存在，继续
    }
  }

  // 读取文件内容
  const results: Array<{ path: string; content: string }> = [];
  for (const file of keyFiles.slice(0, maxFiles)) {
    try {
      const absolutePath = path.join(workspaceRoot, file);
      const content = await fs.readFile(absolutePath, 'utf-8');
      // 限制文件内容长度
      const maxContentLength = 5000;
      const truncatedContent = content.length > maxContentLength 
        ? content.slice(0, maxContentLength) + '\n... (文件内容较长，已截断)'
        : content;
      results.push({ path: file, content: truncatedContent });
    } catch (error: any) {
      logger.warn('local-service.tools', 'understandProject.readFileFailed', '读取关键文件失败', {
        file,
        error: error.message
      });
    }
  }

  return results;
}

/**
 * 获取项目文件列表（简化版）
 */
async function getProjectFileList(workspaceRoot: string, maxFiles: number = 100): Promise<string[]> {
  const files: string[] = [];
  const ignoredDirs = ['node_modules', '.git', 'dist', 'build', 'out', '.vscode', '.idea'];

  async function scanDir(dir: string, depth: number = 0): Promise<void> {
    if (depth > 3 || files.length >= maxFiles) return;

    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (files.length >= maxFiles) break;
        if (ignoredDirs.includes(entry.name)) continue;

        const fullPath = path.join(dir, entry.name);
        const relativePath = path.relative(workspaceRoot, fullPath).replace(/\\/g, '/');

        if (entry.isDirectory()) {
          await scanDir(fullPath, depth + 1);
        } else if (entry.isFile()) {
          files.push(relativePath);
        }
      }
    } catch {
      // 忽略无法访问的目录
    }
  }

  await scanDir(workspaceRoot);
  return files.slice(0, maxFiles);
}

/**
 * 项目理解工具定义
 */
export const understandProjectTool: ToolDefinition = {
  name: 'understand_project',
  description: '深度理解项目（架构、代码风格、技术栈、设计模式等）。用于在代码生成或修改前全面理解项目。',
  category: ToolCategory.CODE_UNDERSTANDING,
  architecture: ToolArchitecture.LLM_DRIVEN,
  promptFile: 'prompts/tools/understand_project.txt',
  parameters: {
    type: 'object',
    properties: {
      question: {
        type: 'string',
        description: '用户问题（可选，用于动态加载相关项目信息）'
      },
      depth: {
        type: 'number',
        description: '理解深度：1（摘要）、2（结构）、3（代码）、4（依赖）'
      },
      focusAreas: {
        type: 'array',
        items: {
          type: 'string',
          enum: ['architecture', 'code_style', 'tech_stack', 'dependencies', 'patterns', 'all'],
          description: '关注领域'
        },
        description: '关注领域（可选，默认all）'
      }
    },
    required: []
  },
  permissions: [
    {
      type: 'read',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { question, depth = 2, focusAreas = ['all'] } = params;

    try {
      // 获取项目文件列表
      const fileList = await getProjectFileList(context.workspaceRoot, depth >= 3 ? 200 : 50);
      
      // 读取关键文件
      const keyFiles = await readKeyFiles(context.workspaceRoot, depth >= 3 ? 15 : 5);

      // 构建文件列表文本
      const fileListText = fileList.length > 0
        ? fileList.slice(0, 50).join('\n') + (fileList.length > 50 ? `\n... (共${fileList.length}个文件)` : '')
        : '无文件';

      // 构建关键文件内容文本
      const keyFilesContent = keyFiles.map(f => `\n### ${f.path}\n\`\`\`\n${f.content}\n\`\`\``).join('\n');

      // 构建关注领域文本
      const focusAreasText = focusAreas.includes('all')
        ? '全部领域（架构、代码风格、技术栈、依赖关系、设计模式）'
        : focusAreas.join('、');

      // 构建提示词
      const prompt = `请深度分析以下项目，理解项目的架构、代码风格、技术栈、设计模式等。

项目根目录：${context.workspaceRoot}

项目文件列表（前50个）：
${fileListText}

项目关键文件内容：
${keyFilesContent}

用户问题（可选）：${question || '无'}

请根据用户问题和项目信息，生成项目理解报告，包含以下内容：

**项目架构：**
- 项目类型（Web应用、CLI工具、库、微服务等）
- 架构模式（MVC、MVVM、微服务、单体等）
- 目录结构组织方式
- 模块划分和职责

**技术栈：**
- 主要编程语言
- 使用的框架和库
- 构建工具和包管理器
- 测试框架

**代码风格：**
- 命名规范
- 代码组织方式
- 注释风格
- 设计模式使用情况

**依赖关系：**
- 主要模块依赖关系
- 外部依赖
- 内部模块耦合度

**项目特征：**
- 项目复杂度（simple/medium/complex）
- 项目成熟度（prototype/development/production）
- 团队规模（solo/small/medium/large）
- 业务领域

**根据用户问题的重点关注：**
${focusAreasText}

请以JSON格式返回分析结果，包含以下字段：
- projectType: 项目类型（字符串）
- architecture: 架构模式（字符串）
- techStack: 技术栈（对象，包含language、frameworks、libraries、buildTools、testFramework）
- codeStyle: 代码风格（对象，包含namingConvention、organization、commentStyle、designPatterns）
- dependencies: 依赖关系（对象，包含modules、external、coupling）
- characteristics: 项目特征（对象，包含complexity、maturity、teamSize、domain）
- summary: 项目摘要（字符串，500字符以内）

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
        traceId: context.traceId || `understand-project-${Date.now()}`
      };

      logger.info('local-service.tools', 'understandProject.start', '开始项目理解分析', {
        workspaceRoot: context.workspaceRoot,
        depth,
        focusAreas,
        traceId: chatRequest.traceId
      });

      const response = await ollamaClient.chat(chatRequest);
      const llmResponse = response.message || '';

      // 尝试解析JSON响应
      let understanding: ProjectUnderstanding;
      try {
        // 尝试从代码块中提取JSON
        const jsonMatch = llmResponse.match(/```json\s*([\s\S]*?)\s*```/) ||
                         llmResponse.match(/```\s*([\s\S]*?)\s*```/);
        const jsonText = jsonMatch ? jsonMatch[1] : llmResponse;
        understanding = JSON.parse(jsonText.trim());
      } catch (parseError) {
        logger.warn('local-service.tools', 'understandProject.parseFailed', 'JSON解析失败，使用文本解析', {
          error: (parseError as Error).message
        });

        // 简单的文本解析（fallback）
        understanding = {
          projectType: 'unknown',
          architecture: 'unknown',
          techStack: {
            language: 'unknown',
            frameworks: [],
            libraries: [],
            buildTools: []
          },
          codeStyle: {
            namingConvention: 'unknown',
            organization: 'unknown',
            commentStyle: 'unknown',
            designPatterns: []
          },
          dependencies: {
            modules: [],
            external: [],
            coupling: 'unknown'
          },
          characteristics: {
            complexity: 'medium',
            maturity: 'development',
            teamSize: 'small',
            domain: 'unknown'
          },
          summary: llmResponse.substring(0, Math.min(llmResponse.length, 500))
        };
      }

      const duration = Date.now() - startTime;

      logger.info('local-service.tools', 'understandProject.completed', '项目理解分析完成', {
        workspaceRoot: context.workspaceRoot,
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
      logger.error('local-service.tools', 'understandProject.error', '项目理解分析失败', {
        workspaceRoot: context.workspaceRoot,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to understand project: ${error.message}`
      };
    }
  }
};

