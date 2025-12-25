/**
 * 备份文件工具
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';
import { logger } from '../../../observability/logger';

/**
 * 备份文件工具定义
 */
export const backupFileTool: ToolDefinition = {
  name: 'backup_file',
  description: '备份文件。用于保存文件副本，支持多种备份策略（时间戳、版本号等）。',
  category: ToolCategory.FILE_OPERATION,
  architecture: ToolArchitecture.COMMAND_EXECUTION,
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: '要备份的文件路径（相对路径，相对于工作区根目录）'
      },
      backupPath: {
        type: 'string',
        description: '备份文件路径（可选，默认在.aicoding/backups目录，使用时间戳命名）'
      },
      strategy: {
        type: 'string',
        enum: ['timestamp', 'version', 'custom'],
        description: '备份策略：timestamp（时间戳）、version（版本号）、custom（自定义路径）',
        default: 'timestamp'
      }
    },
    required: ['filePath']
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
    let { filePath, backupPath, strategy = 'timestamp' } = params;

    try {
      // 自动处理路径转换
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

      const absolutePath = path.resolve(context.workspaceRoot, filePath);

      // 检查文件是否存在
      let stats;
      try {
        stats = await fs.stat(absolutePath);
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

      // 确定备份路径
      let finalBackupPath: string;
      if (backupPath && strategy === 'custom') {
        // 使用自定义路径
        if (path.isAbsolute(backupPath)) {
          const relativeBackupPath = path.relative(context.workspaceRoot, backupPath);
          if (relativeBackupPath.startsWith('..')) {
            return {
              success: false,
              error: `备份路径 '${backupPath}' 不在工作区内`
            };
          }
          finalBackupPath = backupPath;
        } else {
          finalBackupPath = path.resolve(context.workspaceRoot, backupPath);
        }
      } else {
        // 使用默认备份目录
        const backupDir = path.join(context.workspaceRoot, '.aicoding', 'backups');
        await fs.mkdir(backupDir, { recursive: true });

        const fileName = path.basename(filePath);
        const fileExt = path.extname(fileName);
        const fileBaseName = path.basename(fileName, fileExt);

        if (strategy === 'timestamp') {
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').split('.')[0];
          finalBackupPath = path.join(backupDir, `${fileBaseName}.${timestamp}${fileExt}`);
        } else if (strategy === 'version') {
          // 版本号策略：查找现有备份，递增版本号
          const existingBackups = await fs.readdir(backupDir).catch(() => []);
          const versionPattern = new RegExp(`^${fileBaseName}\\.v(\\d+)\\${fileExt}$`);
          let maxVersion = 0;
          
          for (const backup of existingBackups) {
            const match = backup.match(versionPattern);
            if (match) {
              const version = parseInt(match[1], 10);
              if (version > maxVersion) {
                maxVersion = version;
              }
            }
          }
          
          const nextVersion = maxVersion + 1;
          finalBackupPath = path.join(backupDir, `${fileBaseName}.v${nextVersion}${fileExt}`);
        } else {
          // 默认使用时间戳
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').split('.')[0];
          finalBackupPath = path.join(backupDir, `${fileBaseName}.${timestamp}${fileExt}`);
        }
      }

      // 确保备份目录存在
      const backupDir = path.dirname(finalBackupPath);
      await fs.mkdir(backupDir, { recursive: true });

      // 复制文件
      await fs.copyFile(absolutePath, finalBackupPath);

      const relativeBackupPath = path.relative(context.workspaceRoot, finalBackupPath).replace(/\\/g, '/');

      logger.info('local-service.tools', 'backupFile.success', '文件备份成功', {
        filePath,
        backupPath: relativeBackupPath,
        strategy,
        traceId: context.traceId
      });

      const duration = Date.now() - startTime;

      return {
        success: true,
        data: {
          filePath,
          backupPath: relativeBackupPath,
          strategy,
          size: stats.size,
          timestamp: new Date().toISOString()
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'backupFile.error', '文件备份失败', {
        filePath,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to backup file: ${error.message}`
      };
    }
  }
};

