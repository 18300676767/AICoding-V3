/**
 * 执行命令工具
 * 在工作区中执行shell命令
 */

import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { executeCommand as execCommand, ExecRequest } from '../../../executor/executor';
import { logger } from '../../../observability/logger';

/**
 * 执行命令工具定义
 */
export const executeCommandTool: ToolDefinition = {
  name: 'execute_command',
  description: '在工作区中执行shell命令。用于运行脚本、执行构建命令、运行测试等。适用于用户要求"运行"、"执行"、"启动"某个文件或命令的场景。注意：此工具会实际执行命令，请谨慎使用。',
  category: ToolCategory.EXECUTION,
  architecture: ToolArchitecture.COMMAND_EXECUTION,
  parameters: {
    type: 'object',
    properties: {
      command: {
        type: 'string',
        description: '要执行的命令（如 "python", "node", "npm" 等）'
      },
      args: {
        type: 'array',
        items: {
          type: 'string',
          description: '参数值'
        },
        description: '命令参数（可选，如 ["main.py"] 表示运行 python main.py）',
        default: []
      },
      cwd: {
        type: 'string',
        description: '工作目录（可选，默认为工作区根目录，使用相对路径）',
        default: '.'
      },
      timeout: {
        type: 'number',
        description: '超时时间（毫秒，可选，默认300000即5分钟）',
        default: 300000
      }
    },
    required: ['command']
  },
  permissions: [
    {
      type: 'execute',
      resource: 'command:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { command, args = [], cwd = '.', timeout = 300000 } = params;

    try {
      if (!command) {
        return {
          success: false,
          error: 'command is required'
        };
      }

      logger.info('local-service.tools', 'executeCommand.start', '开始执行命令', {
        command,
        args,
        cwd,
        traceId: context.traceId
      });

      const execRequest: ExecRequest = {
        cmd: command,
        args: Array.isArray(args) ? args : [],
        cwd,
        timeoutMs: timeout,
        traceId: context.traceId || `exec-${Date.now()}`
      };

      const result = await execCommand(execRequest, context.workspaceRoot);

      const duration = Date.now() - startTime;

      logger.info('local-service.tools', 'executeCommand.completed', '命令执行完成', {
        command,
        exitCode: result.exitCode,
        duration,
        traceId: context.traceId
      });

      return {
        success: result.exitCode === 0,
        data: {
          exitCode: result.exitCode,
          stdout: result.stdout,
          stderr: result.stderr,
          duration: result.durationMs
        },
        error: result.exitCode !== 0 ? `命令执行失败，退出码: ${result.exitCode}` : undefined,
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'executeCommand.error', '命令执行失败', {
        command,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to execute command: ${error.message}`
      };
    }
  }
};

