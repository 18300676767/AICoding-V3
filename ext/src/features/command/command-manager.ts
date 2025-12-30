/**
 * Command 管理器
 * 
 * 协调命令功能的所有组件
 */

import { IModule, ModuleContext } from '../../core/types';
import { CommandValidator, CommandDefinition } from './services/command-validator';
import { CommandExecutor, CommandExecutionResult } from './services/command-executor';
import * as vscode from 'vscode';

/**
 * Command 管理器类
 */
export class CommandManager implements IModule {
  name = 'command-manager';
  version = '1.0.0';
  dependencies = [];

  private context: ModuleContext | null = null;
  private validator: CommandValidator | null = null;
  private executor: CommandExecutor | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 创建服务
    this.validator = new CommandValidator(context);
    this.executor = new CommandExecutor(context);

    // 注册服务
    context.injector.register('command-validator', this.validator);
    context.injector.register('command-executor', this.executor);

    // 监听命令相关事件
    context.eventBus.on('command:execute', this.handleExecute.bind(this));
    context.eventBus.on('command:action:execute', this.handleExecute.bind(this));

    console.log('[CommandManager] Command manager initialized');
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理命令执行
   */
  private async handleExecute(data: {
    command: CommandDefinition;
    skipValidation?: boolean;
    skipConfirmation?: boolean;
  }): Promise<void> {
    if (!this.context || !this.validator || !this.executor) {
      return;
    }

    try {
      const { command, skipValidation = false, skipConfirmation = false } = data;

      // 验证命令
      if (!skipValidation) {
        const validation = this.validator.validate(command);
        if (!validation.valid) {
          const errorMsg = `命令验证失败: ${validation.errors?.join('; ')}`;
          this.context.vscode.window.showErrorMessage(errorMsg);
          this.context.eventBus.emit('command:error', {
            command,
            error: errorMsg,
          });
          return;
        }

        // 显示警告
        if (validation.warnings && validation.warnings.length > 0) {
          const warningMsg = `警告: ${validation.warnings.join('; ')}`;
          this.context.vscode.window.showWarningMessage(warningMsg);
        }
      }

      // 检查是否需要确认
      if (!skipConfirmation && this.validator.requiresConfirmation(command)) {
        const confirm = await this.context.vscode.window.showWarningMessage(
          `确定要执行命令 "${command.command}" 吗？`,
          { modal: true },
          '确定',
          '取消'
        );

        if (confirm !== '确定') {
          this.context.eventBus.emit('command:cancelled', { command });
          return;
        }
      }

      // 发送执行开始事件
      this.context.eventBus.emit('command:execution:start', { command });

      // 执行命令
      const result = await this.executor.execute(command);

      // 发送执行结果事件
      this.context.eventBus.emit('command:execution:result', {
        command,
        result,
      });

      // 显示结果
      if (result.success) {
        if (result.stdout) {
          this.context.vscode.window.showInformationMessage(
            `命令执行成功: ${command.command}`
          );
        }
      } else {
        const errorMsg = `命令执行失败: ${result.error || result.stderr}`;
        this.context.vscode.window.showErrorMessage(errorMsg);
        this.context.eventBus.emit('command:error', {
          command,
          result,
          error: errorMsg,
        });
      }
    } catch (error: any) {
      console.error('[CommandManager] Command execution failed:', error);

      const errorMsg = `命令执行失败: ${error.message || 'Unknown error'}`;
      this.context.vscode.window.showErrorMessage(errorMsg);

      this.context.eventBus.emit('command:error', {
        command: data.command,
        error: errorMsg,
      });
    }
  }

  /**
   * 获取命令验证器
   * @returns 命令验证器
   */
  getValidator(): CommandValidator | null {
    return this.validator;
  }

  /**
   * 获取命令执行器
   * @returns 命令执行器
   */
  getExecutor(): CommandExecutor | null {
    return this.executor;
  }
}

