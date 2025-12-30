/**
 * 命令执行器
 * 
 * 执行各种类型的命令
 */

import { ModuleContext } from '../../../core/types';
import { CommandDefinition, CommandType } from './command-validator';
import { LocalServiceClient } from '../../../communication/local-service/client';
import * as vscode from 'vscode';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

/**
 * 命令执行结果
 */
export interface CommandExecutionResult {
  /** 是否成功 */
  success: boolean;
  
  /** 退出码 */
  exitCode: number;
  
  /** 标准输出 */
  stdout: string;
  
  /** 标准错误 */
  stderr: string;
  
  /** 执行时间（毫秒） */
  duration: number;
  
  /** 错误信息（如果失败） */
  error?: string;
}

/**
 * 命令执行器类
 */
export class CommandExecutor {
  private context: ModuleContext;
  private localServiceClient: LocalServiceClient | null = null;
  private vscode: typeof vscode;

  constructor(context: ModuleContext) {
    this.context = context;
    this.vscode = context.vscode;

    // 获取 Local Service 客户端
    try {
      this.localServiceClient = context.injector.get<LocalServiceClient>(
        'local-service-client'
      );
    } catch (error) {
      console.warn('[CommandExecutor] Local Service client not available');
    }
  }

  /**
   * 执行命令
   * @param command 命令定义
   * @returns 执行结果
   */
  async execute(command: CommandDefinition): Promise<CommandExecutionResult> {
    const startTime = Date.now();

    try {
      switch (command.type) {
        case CommandType.SHELL:
          return await this.executeShellCommand(command, startTime);

        case CommandType.VSCODE:
          return await this.executeVSCodeCommand(command, startTime);

        case CommandType.CUSTOM:
          return await this.executeCustomCommand(command, startTime);

        default:
          throw new Error(`Unsupported command type: ${command.type}`);
      }
    } catch (error: any) {
      const duration = Date.now() - startTime;
      return {
        success: false,
        exitCode: -1,
        stdout: '',
        stderr: error.message || String(error),
        duration,
        error: error.message || String(error),
      };
    }
  }

  /**
   * 执行 Shell 命令
   */
  private async executeShellCommand(
    command: CommandDefinition,
    startTime: number
  ): Promise<CommandExecutionResult> {
    // 优先使用 Local Service
    if (this.localServiceClient) {
      try {
        const result = await this.localServiceClient.executeTool('exec_command', {
          cmd: command.command,
          args: command.args || [],
          cwd: command.cwd,
          env: command.env,
          timeoutMs: command.timeout || 30000,
        });

        const duration = Date.now() - startTime;
        return {
          success: result.exitCode === 0,
          exitCode: result.exitCode || 0,
          stdout: result.stdout || '',
          stderr: result.stderr || '',
          duration,
        };
      } catch (error) {
        console.warn('[CommandExecutor] Local Service execution failed, using local method:', error);
      }
    }

    // 回退到本地执行
    const cwd = command.cwd || this.getWorkspaceRoot();
    const env = { ...process.env, ...command.env };

    try {
      const fullCommand = command.args
        ? `${command.command} ${command.args.join(' ')}`
        : command.command;

      const { stdout, stderr } = await execAsync(fullCommand, {
        cwd,
        env,
        timeout: command.timeout || 30000,
      });

      const duration = Date.now() - startTime;
      return {
        success: true,
        exitCode: 0,
        stdout: stdout || '',
        stderr: stderr || '',
        duration,
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;
      return {
        success: false,
        exitCode: error.code || -1,
        stdout: error.stdout || '',
        stderr: error.stderr || error.message || '',
        duration,
        error: error.message || String(error),
      };
    }
  }

  /**
   * 执行 VS Code 命令
   */
  private async executeVSCodeCommand(
    command: CommandDefinition,
    startTime: number
  ): Promise<CommandExecutionResult> {
    try {
      const result = await this.vscode.commands.executeCommand(
        command.command,
        ...(command.args || [])
      );

      const duration = Date.now() - startTime;
      return {
        success: true,
        exitCode: 0,
        stdout: JSON.stringify(result),
        stderr: '',
        duration,
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;
      return {
        success: false,
        exitCode: -1,
        stdout: '',
        stderr: error.message || String(error),
        duration,
        error: error.message || String(error),
      };
    }
  }

  /**
   * 执行自定义命令
   */
  private async executeCustomCommand(
    command: CommandDefinition,
    startTime: number
  ): Promise<CommandExecutionResult> {
    // 自定义命令可以通过事件总线处理
    this.context.eventBus.emit('command:custom:execute', {
      command: command.command,
      args: command.args,
    });

    const duration = Date.now() - startTime;
    return {
      success: true,
      exitCode: 0,
      stdout: 'Custom command executed',
      stderr: '',
      duration,
    };
  }

  /**
   * 获取工作区根目录
   */
  private getWorkspaceRoot(): string | undefined {
    const folders = this.vscode.workspace.workspaceFolders;
    return folders?.[0]?.uri.fsPath;
  }
}

