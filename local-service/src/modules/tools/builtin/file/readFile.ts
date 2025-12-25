/**
 * 读取文件工具
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';

/**
 * 读取文件工具定义
 */
export const readFileTool: ToolDefinition = {
  name: 'read_file',
  description: '读取项目中的文件内容。用于理解代码逻辑、查看配置、分析依赖关系等。',
  category: ToolCategory.FILE_OPERATION,
  architecture: ToolArchitecture.STATIC_ANALYSIS,
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: '文件的相对路径（相对于工作区根目录），使用正斜杠分隔符'
      },
      maxLines: {
        type: 'number',
        description: '最大读取行数（可选，默认读取全部，超过会截断）',
        default: 1000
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
    let { filePath, maxLines = 1000 } = params;

    try {
      // 自动处理路径转换：如果提供了绝对路径，转换为相对路径
      if (path.isAbsolute(filePath)) {
        const relativePath = path.relative(context.workspaceRoot, filePath);
        if (relativePath.startsWith('..')) {
          return {
            success: false,
            error: `文件路径 '${filePath}' 不在工作区内。工作区根目录：${context.workspaceRoot}`
          };
        }
        filePath = relativePath.replace(/\\/g, '/');
      }

      // 验证路径
      const pathValidation = validateWorkspacePath(filePath, context.workspaceRoot);
      if (!pathValidation.valid) {
        return {
          success: false,
          error: pathValidation.reason
        };
      }

      // 解析绝对路径
      const absolutePath = path.resolve(context.workspaceRoot, filePath);

      // 检查文件是否存在
      try {
        const stats = await fs.stat(absolutePath);
        if (!stats.isFile()) {
          return {
            success: false,
            error: `Path '${filePath}' is not a file`
          };
        }
      } catch (error: any) {
        if (error.code === 'ENOENT') {
          return {
            success: false,
            error: `File '${filePath}' not found`
          };
        }
        throw error;
      }

      // 读取文件内容
      const content = await fs.readFile(absolutePath, 'utf-8');

      // 如果指定了最大行数，截断内容
      let finalContent = content;
      if (maxLines > 0) {
        const lines = content.split('\n');
        if (lines.length > maxLines) {
          finalContent = lines.slice(0, maxLines).join('\n') + `\n... (truncated, total ${lines.length} lines)`;
        }
      }

      const duration = Date.now() - startTime;

      return {
        success: true,
        data: {
          path: filePath,
          content: finalContent,
          totalLines: content.split('\n').length,
          truncated: finalContent !== content
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      return {
        success: false,
        error: `Failed to read file: ${error.message}`
      };
    }
  }
};

