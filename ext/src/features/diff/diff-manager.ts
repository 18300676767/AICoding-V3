/**
 * Diff 管理器
 * 
 * 协调 Diff 功能的所有组件
 */

import { IModule, ModuleContext } from '../../core/types';

/**
 * Diff 管理器类
 */
export class DiffManager implements IModule {
  name = 'diff-manager';
  version = '1.0.0';

  private context: ModuleContext | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 注册命令
    const previewCommand = context.vscode.commands.registerCommand(
      'aicoding.previewDiff',
      () => {
        context.eventBus.emit('diff:action:preview', {});
      }
    );

    const applyCommand = context.vscode.commands.registerCommand(
      'aicoding.applyDiff',
      () => {
        context.eventBus.emit('diff:action:apply', {});
      }
    );

    const rollbackCommand = context.vscode.commands.registerCommand(
      'aicoding.rollback',
      () => {
        context.eventBus.emit('diff:action:rollback', {});
      }
    );

    // 注册到扩展上下文
    if (context.extensionContext) {
      context.extensionContext.subscriptions.push(
        previewCommand,
        applyCommand,
        rollbackCommand
      );
    }

    // 监听 Diff 相关事件
    context.eventBus.on('diff:preview', this.handlePreview.bind(this));
    context.eventBus.on('diff:apply', this.handleApply.bind(this));
    context.eventBus.on('diff:rollback', this.handleRollback.bind(this));
    context.eventBus.on('diff:action:preview', this.handlePreview.bind(this));
    context.eventBus.on('diff:action:apply', this.handleApply.bind(this));
    context.eventBus.on('diff:action:rollback', this.handleRollback.bind(this));

    console.log('[DiffManager] Diff manager initialized');
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理 Diff 预览
   */
  private async handlePreview(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    // 转发到 Diff 预览处理器
    this.context.eventBus.emit('diff:handler:preview', data);
  }

  /**
   * 处理 Diff 应用
   */
  private async handleApply(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    // 转发到 Diff 应用处理器
    this.context.eventBus.emit('diff:handler:apply', data);
  }

  /**
   * 处理 Diff 回滚
   */
  private async handleRollback(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    // 转发到 Diff 回滚处理器
    this.context.eventBus.emit('diff:handler:rollback', data);
  }
}

