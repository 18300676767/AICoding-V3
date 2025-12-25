/**
 * 列出文件工具
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';

/**
 * 列出文件工具定义
 */
export const listFilesTool: ToolDefinition = {
  name: 'list_files',
  description: '列出目录下的文件和子目录。用于探索项目结构。',
  category: ToolCategory.FILE_OPERATION,
  architecture: ToolArchitecture.STATIC_ANALYSIS,
  parameters: {
    type: 'object',
    properties: {
      directory: {
        type: 'string',
        description: '目录的相对路径（相对于工作区根目录），使用正斜杠分隔符。默认为根目录（"."）',
        default: '.'
      },
      recursive: {
        type: 'boolean',
        description: '是否递归列出子目录（可选，默认 false）',
        default: false
      },
      maxDepth: {
        type: 'number',
        description: '最大递归深度（当 recursive=true 时有效，默认 3）',
        default: 3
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
    const { directory = '.', recursive = false, maxDepth = 3 } = params;

    try {
      // 验证路径
      const pathValidation = validateWorkspacePath(directory, context.workspaceRoot);
      if (!pathValidation.valid) {
        return {
          success: false,
          error: pathValidation.reason
        };
      }

      // 解析绝对路径
      const absolutePath = path.resolve(context.workspaceRoot, directory);

      // 检查目录是否存在
      try {
        const stats = await fs.stat(absolutePath);
        if (!stats.isDirectory()) {
          return {
            success: false,
            error: `Path '${directory}' is not a directory`
          };
        }
      } catch (error: any) {
        if (error.code === 'ENOENT') {
          return {
            success: false,
            error: `Directory '${directory}' not found`
          };
        }
        throw error;
      }

      // 列出文件
      const files: Array<{ path: string; type: 'file' | 'directory'; size?: number }> = [];

      async function listDirectory(dirPath: string, relativePath: string, depth: number): Promise<void> {
        if (depth > maxDepth) {
          return;
        }

        const entries = await fs.readdir(dirPath, { withFileTypes: true });

        for (const entry of entries) {
          // 忽略隐藏文件和常见忽略目录
          if (entry.name.startsWith('.') && entry.name !== '.') {
            continue;
          }

          const entryPath = path.join(dirPath, entry.name);
          const entryRelativePath = path.join(relativePath, entry.name).replace(/\\/g, '/');

          if (entry.isDirectory()) {
            files.push({
              path: entryRelativePath,
              type: 'directory'
            });

            if (recursive && depth < maxDepth) {
              await listDirectory(entryPath, entryRelativePath, depth + 1);
            }
          } else if (entry.isFile()) {
            const stats = await fs.stat(entryPath);
            files.push({
              path: entryRelativePath,
              type: 'file',
              size: stats.size
            });
          }
        }
      }

      await listDirectory(absolutePath, directory === '.' ? '' : directory, 0);

      const duration = Date.now() - startTime;

      return {
        success: true,
        data: {
          directory,
          files,
          count: files.length
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      return {
        success: false,
        error: `Failed to list files: ${error.message}`
      };
    }
  }
};

