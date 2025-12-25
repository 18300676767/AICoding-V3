/**
 * 清除缓存工具
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { logger } from '../../../observability/logger';

/**
 * 清除缓存工具定义
 */
export const clearCacheTool: ToolDefinition = {
  name: 'clear_cache',
  description: '清除缓存。用于清除项目理解、代码分析等缓存。支持按类型清除或按模式清除。',
  category: ToolCategory.FILE_OPERATION,
  architecture: ToolArchitecture.COMMAND_EXECUTION,
  parameters: {
    type: 'object',
    properties: {
      cacheType: {
        type: 'string',
        enum: ['all', 'project', 'code', 'user', 'context'],
        description: '缓存类型：all（全部）、project（项目）、code（代码）、user（用户）、context（上下文）',
        default: 'all'
      },
      pattern: {
        type: 'string',
        description: '缓存模式（可选，如 "project-understanding:*"）'
      }
    },
    required: []
  },
  permissions: [
    {
      type: 'write',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { cacheType = 'all', pattern } = params;

    try {
      const cacheDir = path.join(context.workspaceRoot, '.aicoding', 'cache');
      const cleared: string[] = [];
      let totalCleared = 0;

      // 检查缓存目录是否存在
      try {
        await fs.access(cacheDir);
      } catch {
        // 缓存目录不存在，返回成功
        return {
          success: true,
          data: {
            cacheType,
            cleared: [],
            totalCleared: 0,
            message: '缓存目录不存在，无需清除'
          },
          metadata: {
            duration: Date.now() - startTime
          }
        };
      }

      // 根据类型清除缓存
      if (pattern) {
        // 按模式清除
        const entries = await fs.readdir(cacheDir);
        for (const entry of entries) {
          if (entry.match(new RegExp(pattern.replace(/\*/g, '.*')))) {
            const entryPath = path.join(cacheDir, entry);
            try {
              const stats = await fs.stat(entryPath);
              if (stats.isFile()) {
                await fs.unlink(entryPath);
                cleared.push(entry);
                totalCleared++;
              } else if (stats.isDirectory()) {
                await fs.rm(entryPath, { recursive: true });
                cleared.push(entry);
                totalCleared++;
              }
            } catch (error: any) {
              logger.warn('local-service.tools', 'clearCache.failed', '清除缓存项失败', {
                entry,
                error: error.message
              });
            }
          }
        }
      } else {
        // 按类型清除
        const cacheTypeMap: Record<string, string[]> = {
          project: ['project-understanding-*', 'project-structure-*'],
          code: ['code-analysis-*', 'code-structure-*'],
          user: ['user-profile-*'],
          context: ['context-analysis-*'],
          all: ['*']
        };

        const patterns = cacheTypeMap[cacheType] || ['*'];
        const entries = await fs.readdir(cacheDir);

        for (const entry of entries) {
          const shouldClear = patterns.some(p => {
            const regex = new RegExp('^' + p.replace(/\*/g, '.*') + '$');
            return regex.test(entry);
          });

          if (shouldClear) {
            const entryPath = path.join(cacheDir, entry);
            try {
              const stats = await fs.stat(entryPath);
              if (stats.isFile()) {
                await fs.unlink(entryPath);
                cleared.push(entry);
                totalCleared++;
              } else if (stats.isDirectory()) {
                await fs.rm(entryPath, { recursive: true });
                cleared.push(entry);
                totalCleared++;
              }
            } catch (error: any) {
              logger.warn('local-service.tools', 'clearCache.failed', '清除缓存项失败', {
                entry,
                error: error.message
              });
            }
          }
        }
      }

      logger.info('local-service.tools', 'clearCache.success', '缓存清除成功', {
        cacheType,
        pattern,
        totalCleared,
        traceId: context.traceId
      });

      const duration = Date.now() - startTime;

      return {
        success: true,
        data: {
          cacheType,
          pattern: pattern || 'none',
          cleared,
          totalCleared
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'clearCache.error', '缓存清除失败', {
        cacheType,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to clear cache: ${error.message}`
      };
    }
  }
};

