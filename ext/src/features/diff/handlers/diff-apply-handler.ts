/**
 * Diff 应用处理器
 * 
 * 处理 Diff 应用请求
 */

import { IModule, ModuleContext } from '../../../core/types';
import { DiffApplyService, DiffApplyOptions } from '../services/diff-apply-service';
import { DiffChange } from '../services/diff-preview-service';
import * as vscode from 'vscode';

/**
 * Diff 应用处理器
 */
export class DiffApplyHandler implements IModule {
  name = 'diff-apply-handler';
  version = '1.0.0';
  dependencies = ['communication-manager', 'diff-apply-service'];

  private context: ModuleContext | null = null;
  private applyService: DiffApplyService | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 获取应用服务
    try {
      this.applyService = context.injector.get<DiffApplyService>(
        'diff-apply-service'
      );
    } catch (error) {
      // 如果服务未注册，创建新实例
      this.applyService = new DiffApplyService(context);
      context.injector.register('diff-apply-service', this.applyService);
    }

    // 监听事件
    context.eventBus.on('diff:handler:apply', this.handleApply.bind(this));
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理 Diff 应用
   */
  private async handleApply(data: {
    changes: DiffChange[];
    options?: DiffApplyOptions;
    chatSectionId?: string;
  }): Promise<void> {
    if (!this.context || !this.applyService) {
      return;
    }

    try {
      const { changes, options = {}, chatSectionId } = data;

      // 获取工作区根目录
      const workspaceRoot =
        options.workspaceRoot ||
        this.context.vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

      // 执行应用
      const result = await this.applyService.applyDiff(changes, {
        ...options,
        workspaceRoot,
      });

      // 验证应用结果
      const validation = this.applyService.validateApplyResult(result);

      // 处理错误
      if (!validation.success) {
        const errorMsg = `Diff 应用失败: ${validation.errors.join('; ')}`;
        this.context.vscode.window.showErrorMessage(errorMsg);

        this.context.eventBus.emit('diff:apply:error', {
          result,
          errors: validation.errors,
          chatSectionId,
        });

        // 发送到 Webview
        this.context.eventBus.emit('ui:sidebar:message', {
          type: 'WORKSPACE_CHANGE_APPLIED',
          success: false,
          chatSectionId,
          errorMessage: errorMsg,
        });

        return;
      }

      // 处理警告
      if (validation.warnings.length > 0) {
        const warningMsg = `警告: ${validation.warnings.join('; ')}`;
        this.context.vscode.window.showWarningMessage(warningMsg);
      }

      // 发送应用结果事件
      this.context.eventBus.emit('diff:apply:result', {
        result,
        chatSectionId,
      });

      // 显示成功信息
      const successMsg = `应用成功: ${result.applied.length} 个文件${
        result.snapshotId ? `, 快照: ${result.snapshotId}` : ''
      }`;
      this.context.vscode.window.showInformationMessage(successMsg);

      // 发送到 Webview
      this.context.eventBus.emit('ui:sidebar:message', {
        type: 'WORKSPACE_CHANGE_APPLIED',
        success: true,
        chatSectionId,
        applied: result.applied,
        snapshotId: result.snapshotId,
      });

      // 刷新文件资源管理器
      this.context.vscode.commands.executeCommand(
        'workbench.files.action.refreshFilesExplorer'
      );
    } catch (error: any) {
      console.error('[DiffApplyHandler] Apply failed:', error);

      const errorMsg = `Diff 应用失败: ${error.message || 'Unknown error'}`;
      this.context.vscode.window.showErrorMessage(errorMsg);

      this.context.eventBus.emit('diff:apply:error', {
        error: error.message,
        chatSectionId: data.chatSectionId,
      });

      // 发送到 Webview
      this.context.eventBus.emit('ui:sidebar:message', {
        type: 'WORKSPACE_CHANGE_APPLIED',
        success: false,
        chatSectionId: data.chatSectionId,
        errorMessage: errorMsg,
      });
    }
  }
}

