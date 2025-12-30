/**
 * Diff 回滚处理器
 * 
 * 处理 Diff 回滚请求
 */

import { IModule, ModuleContext } from '../../../core/types';
import { LocalServiceClient } from '../../../communication/local-service/client';
import * as vscode from 'vscode';

/**
 * Diff 回滚处理器
 */
export class DiffRollbackHandler implements IModule {
  name = 'diff-rollback-handler';
  version = '1.0.0';
  dependencies = ['communication-manager'];

  private context: ModuleContext | null = null;
  private localServiceClient: LocalServiceClient | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 获取 Local Service 客户端
    try {
      this.localServiceClient = context.injector.get<LocalServiceClient>(
        'local-service-client'
      );
    } catch (error) {
      console.error('[DiffRollbackHandler] Failed to get Local Service client:', error);
      return;
    }

    // 监听事件
    context.eventBus.on('diff:handler:rollback', this.handleRollback.bind(this));
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理 Diff 回滚
   */
  private async handleRollback(data: { snapshotId: string }): Promise<void> {
    if (!this.context || !this.localServiceClient) {
      return;
    }

    try {
      const { snapshotId } = data;

      if (!snapshotId) {
        this.context.vscode.window.showWarningMessage('快照 ID 不能为空');
        return;
      }

      // 确认回滚
      const confirm = await this.context.vscode.window.showWarningMessage(
        `确定要回滚到快照 ${snapshotId} 吗？此操作不可撤销。`,
        { modal: true },
        '确定',
        '取消'
      );

      if (confirm !== '确定') {
        return;
      }

      // 执行回滚（需要 Local Service 支持 rollback 方法）
      // 注意：这里需要根据实际的 Local Service API 实现
      // const result = await this.localServiceClient.rollback(snapshotId);

      // 暂时显示提示
      this.context.vscode.window.showInformationMessage(
        `回滚功能待实现，快照 ID: ${snapshotId}`
      );

      // 发送回滚结果事件
      this.context.eventBus.emit('diff:rollback:result', {
        snapshotId,
        success: false,
        message: '回滚功能待实现',
      });
    } catch (error: any) {
      console.error('[DiffRollbackHandler] Rollback failed:', error);

      const errorMsg = `Diff 回滚失败: ${error.message || 'Unknown error'}`;
      this.context.vscode.window.showErrorMessage(errorMsg);

      this.context.eventBus.emit('diff:rollback:error', {
        error: error.message,
      });
    }
  }
}

