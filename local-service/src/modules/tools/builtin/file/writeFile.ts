/**
 * 写入文件工具
 * 支持覆盖和追加模式
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';
import { logger } from '../../../observability/logger';

/**
 * 写入文件工具定义
 */
export const writeFileTool: ToolDefinition = {
  name: 'write_file',
  description: '写入文件内容。支持覆盖模式和追加模式。用于修改现有文件或追加内容。',
  category: ToolCategory.FILE_OPERATION,
  architecture: ToolArchitecture.COMMAND_EXECUTION,
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: '文件路径（相对路径，相对于工作区根目录），使用正斜杠分隔符'
      },
      content: {
        type: 'string',
        description: '要写入的内容'
      },
      mode: {
        type: 'string',
        enum: ['overwrite', 'append'],
        description: '写入模式：overwrite（覆盖，默认）、append（追加）',
        default: 'overwrite'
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
    let { filePath, content, mode = 'overwrite', createDirectories = true } = params;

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

      // 根据模式写入文件
      if (mode === 'append') {
        // 追加模式
        await fs.appendFile(absolutePath, content, 'utf-8');
      } else {
        // 覆盖模式
        await fs.writeFile(absolutePath, content, 'utf-8');
      }

      logger.info('local-service.tools', 'writeFile.success', '文件写入成功', {
        filePath,
        mode,
        fileExists,
        traceId: context.traceId
      });

      const duration = Date.now() - startTime;

      return {
        success: true,
        data: {
          path: filePath,
          mode,
          written: true,
          fileExisted: fileExists,
          size: content.length,
          lines: content.split('\n').length
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'writeFile.error', '文件写入失败', {
        filePath,
        mode,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to write file: ${error.message}`
      };
    }
  }
};

