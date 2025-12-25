/**
 * 移动文件工具
 * 支持移动和重命名文件
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';
import { logger } from '../../../observability/logger';

/**
 * 移动文件工具定义
 */
export const moveFileTool: ToolDefinition = {
  name: 'move_file',
  description: '移动或重命名文件。用于重构文件结构、调整目录。',
  category: ToolCategory.FILE_OPERATION,
  architecture: ToolArchitecture.COMMAND_EXECUTION,
  parameters: {
    type: 'object',
    properties: {
      sourcePath: {
        type: 'string',
        description: '源文件路径（相对路径，相对于工作区根目录）'
      },
      targetPath: {
        type: 'string',
        description: '目标文件路径（相对路径，相对于工作区根目录）'
      },
      createDirectories: {
        type: 'boolean',
        description: '如果目标目录不存在，是否自动创建（可选，默认 true）',
        default: true
      },
      overwrite: {
        type: 'boolean',
        description: '如果目标文件已存在，是否覆盖（可选，默认 false）',
        default: false
      }
    },
    required: ['sourcePath', 'targetPath']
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
    let { sourcePath, targetPath, createDirectories = true, overwrite = false } = params;

    try {
      // 自动处理路径转换
      if (path.isAbsolute(sourcePath)) {
        const relativePath = path.relative(context.workspaceRoot, sourcePath);
        if (relativePath.startsWith('..')) {
          return {
            success: false,
            error: `源文件路径 '${sourcePath}' 不在工作区内`
          };
        }
        sourcePath = relativePath.replace(/\\/g, '/');
      }

      if (path.isAbsolute(targetPath)) {
        const relativePath = path.relative(context.workspaceRoot, targetPath);
        if (relativePath.startsWith('..')) {
          return {
            success: false,
            error: `目标文件路径 '${targetPath}' 不在工作区内`
          };
        }
        targetPath = relativePath.replace(/\\/g, '/');
      }

      // 验证源路径
      const sourceValidation = validateWorkspacePath(sourcePath, context.workspaceRoot);
      if (!sourceValidation.valid) {
        return {
          success: false,
          error: `源路径无效: ${sourceValidation.reason}`
        };
      }

      // 验证目标路径
      const targetValidation = validateWorkspacePath(targetPath, context.workspaceRoot);
      if (!targetValidation.valid) {
        return {
          success: false,
          error: `目标路径无效: ${targetValidation.reason}`
        };
      }

      const absoluteSourcePath = path.resolve(context.workspaceRoot, sourcePath);
      const absoluteTargetPath = path.resolve(context.workspaceRoot, targetPath);

      // 检查源文件是否存在
      let sourceStats;
      try {
        sourceStats = await fs.stat(absoluteSourcePath);
        if (!sourceStats.isFile()) {
          return {
            success: false,
            error: `源路径 '${sourcePath}' 不是文件`
          };
        }
      } catch (error: any) {
        if (error.code === 'ENOENT') {
          return {
            success: false,
            error: `源文件 '${sourcePath}' 不存在`
          };
        }
        throw error;
      }

      // 检查目标文件是否存在
      let targetExists = false;
      try {
        const targetStats = await fs.stat(absoluteTargetPath);
        if (targetStats.isFile()) {
          targetExists = true;
          if (!overwrite) {
            return {
              success: false,
              error: `目标文件 '${targetPath}' 已存在。设置 overwrite=true 以覆盖`
            };
          }
        } else if (targetStats.isDirectory()) {
          return {
            success: false,
            error: `目标路径 '${targetPath}' 是目录，不是文件`
          };
        }
      } catch (error: any) {
        if (error.code !== 'ENOENT') {
          throw error;
        }
        // 目标文件不存在，继续
      }

      // 创建目标目录（如果需要）
      if (createDirectories) {
        const targetDir = path.dirname(absoluteTargetPath);
        try {
          await fs.mkdir(targetDir, { recursive: true });
        } catch (error: any) {
          if (error.code !== 'EEXIST') {
            throw error;
          }
        }
      }

      // 移动文件
      await fs.rename(absoluteSourcePath, absoluteTargetPath);

      logger.info('local-service.tools', 'moveFile.success', '文件移动成功', {
        sourcePath,
        targetPath,
        overwrite: targetExists,
        traceId: context.traceId
      });

      const duration = Date.now() - startTime;

      return {
        success: true,
        data: {
          sourcePath,
          targetPath,
          moved: true,
          overwritten: targetExists,
          size: sourceStats.size
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'moveFile.error', '文件移动失败', {
        sourcePath,
        targetPath,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to move file: ${error.message}`
      };
    }
  }
};

