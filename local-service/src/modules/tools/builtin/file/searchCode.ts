/**
 * 搜索代码工具
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';

/**
 * 搜索代码工具定义
 */
export const searchCodeTool: ToolDefinition = {
  name: 'search_code',
  description: '在代码中搜索文本或模式。用于查找特定功能、API 调用等。支持正则表达式。',
  category: ToolCategory.CODE_ANALYSIS,
  architecture: ToolArchitecture.STATIC_ANALYSIS,
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: '搜索关键词或正则表达式'
      },
      filePattern: {
        type: 'string',
        description: '文件匹配模式（如 "**/*.ts", "**/*.js"），默认搜索所有文件',
        default: '**/*'
      },
      caseSensitive: {
        type: 'boolean',
        description: '是否区分大小写（可选，默认 false）',
        default: false
      },
      maxResults: {
        type: 'number',
        description: '最大返回结果数（可选，默认 50）',
        default: 50
      }
    },
    required: ['query']
  },
  permissions: [
    {
      type: 'read',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { query, filePattern = '**/*', caseSensitive = false, maxResults = 50 } = params;

    try {
      // 构建正则表达式
      let regex: RegExp;
      try {
        // 尝试作为正则表达式解析
        regex = new RegExp(query, caseSensitive ? 'g' : 'gi');
      } catch {
        // 如果失败，作为普通字符串处理
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        regex = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
      }

      const results: Array<{
        file: string;
        matches: Array<{ line: number; content: string; column?: number }>;
      }> = [];

      // 简单的文件匹配实现（支持 ** 和 *）
      const fileRegex = filePattern
        .replace(/\*\*/g, '.*')
        .replace(/\*/g, '[^/]*')
        .replace(/\./g, '\\.');
      const filePatternRegex = new RegExp(`^${fileRegex}$`);

      async function searchInFile(filePath: string, relativePath: string): Promise<void> {
        if (results.length >= maxResults) {
          return;
        }

        // 检查文件模式匹配
        if (!filePatternRegex.test(relativePath)) {
          return;
        }

        try {
          const content = await fs.readFile(filePath, 'utf-8');
          const lines = content.split('\n');
          const matches: Array<{ line: number; content: string; column?: number }> = [];

          for (let i = 0; i < lines.length && matches.length < 10; i++) {
            const line = lines[i];
            const lineMatches = [...line.matchAll(regex)];

            for (const match of lineMatches) {
              if (match.index !== undefined) {
                matches.push({
                  line: i + 1,
                  content: line.trim(),
                  column: match.index + 1
                });
              }
            }
          }

          if (matches.length > 0) {
            results.push({
              file: relativePath,
              matches
            });
          }
        } catch {
          // 忽略无法读取的文件（二进制文件等）
        }
      }

      async function searchDirectory(dirPath: string, relativePath: string): Promise<void> {
        if (results.length >= maxResults) {
          return;
        }

        try {
          const entries = await fs.readdir(dirPath, { withFileTypes: true });

          for (const entry of entries) {
            if (results.length >= maxResults) {
              break;
            }

            // 忽略隐藏文件和常见忽略目录
            if (entry.name.startsWith('.') && entry.name !== '.') {
              continue;
            }

            const entryPath = path.join(dirPath, entry.name);
            const entryRelativePath = path.join(relativePath, entry.name).replace(/\\/g, '/');

            if (entry.isDirectory()) {
              // 忽略常见目录
              if (['node_modules', '.git', 'dist', 'build', 'out'].includes(entry.name)) {
                continue;
              }
              await searchDirectory(entryPath, entryRelativePath);
            } else if (entry.isFile()) {
              await searchInFile(entryPath, entryRelativePath);
            }
          }
        } catch {
          // 忽略无法访问的目录
        }
      }

      await searchDirectory(context.workspaceRoot, '');

      const duration = Date.now() - startTime;

      return {
        success: true,
        data: {
          query,
          filePattern,
          results: results.slice(0, maxResults),
          totalMatches: results.reduce((sum, r) => sum + r.matches.length, 0),
          filesMatched: results.length
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      return {
        success: false,
        error: `Failed to search code: ${error.message}`
      };
    }
  }
};

