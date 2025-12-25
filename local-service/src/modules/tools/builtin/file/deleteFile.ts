/**
 * 删除文件工具
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';
import { logger } from '../../../observability/logger';

/**
 * 删除文件工具定义
 */
export const deleteFileTool: ToolDefinition = {
  name: 'delete_file',
  description: '删除项目中的文件。用于删除不需要的文件、清理临时文件、移除废弃代码等。注意：删除操作不可逆，请谨慎使用。',
  category: ToolCategory.FILE_OPERATION,
  architecture: ToolArchitecture.COMMAND_EXECUTION,
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: '要删除的文件的相对路径（相对于工作区根目录），使用正斜杠分隔符'
      },
      confirm: {
        type: 'boolean',
        description: '确认删除（可选，默认 false，设置为 true 表示确认删除）',
        default: false
      }
    },
    required: ['filePath']
  },
  permissions: [
    {
      type: 'write',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    let { filePath, confirm = false } = params;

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

      // 检查确认标志
      if (!confirm) {
        return {
          success: false,
          error: '删除文件需要确认。请设置 confirm=true 参数。'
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
            error: `Path '${filePath}' is not a file (可能是目录)`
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

      // 删除文件
      await fs.unlink(absolutePath);

      logger.info('local-service.tools', 'deleteFile.success', '文件删除成功', {
        filePath,
        traceId: context.traceId
      });

      const duration = Date.now() - startTime;

      return {
        success: true,
        data: {
          path: filePath,
          deleted: true
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'deleteFile.error', '文件删除失败', {
        filePath,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to delete file: ${error.message}`
      };
    }
  }
};

