/**
 * 创建文件工具
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';
import { logger } from '../../../observability/logger';

/**
 * 创建文件工具定义
 */
export const createFileTool: ToolDefinition = {
  name: 'create_file',
  description: '创建新文件。用于创建代码文件、配置文件、文档等。如果文件已存在且overwrite=false，将返回错误。',
  category: ToolCategory.FILE_OPERATION,
  architecture: ToolArchitecture.COMMAND_EXECUTION,
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: '文件路径（相对路径，相对于工作区根目录），使用正斜杠分隔符。如果目录不存在会自动创建。'
      },
      content: {
        type: 'string',
        description: '文件内容'
      },
      overwrite: {
        type: 'boolean',
        description: '如果文件已存在，是否覆盖（可选，默认 false）',
        default: false
      },
      createDirectories: {
        type: 'boolean',
        description: '如果目录不存在，是否自动创建（可选，默认 true）',
        default: true
      }
    },
    required: ['filePath', 'content']
  },
  permissions: [
    {
      type: 'write',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    let { filePath, content, overwrite = false, createDirectories = true } = params;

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

      // 检查文件是否已存在
      let fileExists = false;
      try {
        const stats = await fs.stat(absolutePath);
        if (stats.isFile()) {
          fileExists = true;
        } else if (stats.isDirectory()) {
          return {
            success: false,
            error: `Path '${filePath}' is a directory, not a file`
          };
        }
      } catch (error: any) {
        if (error.code !== 'ENOENT') {
          throw error;
        }
        // 文件不存在，继续创建
      }

      // 如果文件已存在且不允许覆盖，返回错误
      if (fileExists && !overwrite) {
        return {
          success: false,
          error: `File '${filePath}' already exists. Set overwrite=true to overwrite it.`
        };
      }

      // 创建目录（如果需要）
      if (createDirectories) {
        const dirPath = path.dirname(absolutePath);
        try {
          await fs.mkdir(dirPath, { recursive: true });
        } catch (error: any) {
          // 如果目录已存在，忽略错误
          if (error.code !== 'EEXIST') {
            throw error;
          }
        }
      }

      // 写入文件内容
      await fs.writeFile(absolutePath, content, 'utf-8');

      logger.info('local-service.tools', 'createFile.success', '文件创建成功', {
        filePath,
        overwrite: fileExists,
        traceId: context.traceId
      });

      const duration = Date.now() - startTime;

      return {
        success: true,
        data: {
          path: filePath,
          created: true,
          overwritten: fileExists,
          size: content.length,
          lines: content.split('\n').length
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'createFile.error', '文件创建失败', {
        filePath,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to create file: ${error.message}`
      };
    }
  }
};

