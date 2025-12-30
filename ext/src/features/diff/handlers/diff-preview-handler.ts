/**
 * Diff 预览处理器
 * 
 * 处理 Diff 预览请求
 */

import { IModule, ModuleContext } from '../../../core/types';
import { DiffPreviewService, DiffChange } from '../services/diff-preview-service';
import * as vscode from 'vscode';

/**
 * Diff 预览处理器
 */
export class DiffPreviewHandler implements IModule {
  name = 'diff-preview-handler';
  version = '1.0.0';
  dependencies = ['communication-manager', 'diff-preview-service'];

  private context: ModuleContext | null = null;
  private previewService: DiffPreviewService | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 获取预览服务
    try {
      this.previewService = context.injector.get<DiffPreviewService>(
        'diff-preview-service'
      );
    } catch (error) {
      // 如果服务未注册，创建新实例
      this.previewService = new DiffPreviewService(context);
      context.injector.register('diff-preview-service', this.previewService);
    }

    // 监听事件
    context.eventBus.on('diff:handler:preview', this.handlePreview.bind(this));
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理 Diff 预览
   */
  private async handlePreview(data: {
    changes: DiffChange[];
    diffMode?: 'git' | 'text';
  }): Promise<void> {
    if (!this.context || !this.previewService) {
      return;
    }

    try {
      const { changes, diffMode = 'git' } = data;

      // 验证变更列表
      const validation = this.previewService.validateChanges(changes);
      if (!validation.valid) {
        const errorMsg = `Diff 预览验证失败: ${validation.errors.join('; ')}`;
        this.context.vscode.window.showErrorMessage(errorMsg);
        this.context.eventBus.emit('diff:preview:error', {
          errors: validation.errors,
        });
        return;
      }

      // 执行预览
      const result = await this.previewService.previewDiff(changes, diffMode);

      // 检查冲突
      if (result.conflicts.length > 0) {
        const conflictMsg = `预览发现冲突: ${result.conflicts.join('; ')}`;
        this.context.vscode.window.showWarningMessage(conflictMsg);
      }

      // 发送预览结果事件
      this.context.eventBus.emit('diff:preview:result', result);

      // 显示预览信息
      if (result.preview.length > 0) {
        const previewMsg = `预览完成: ${result.preview.length} 个文件`;
        this.context.vscode.window.showInformationMessage(previewMsg);
      }
    } catch (error: any) {
      console.error('[DiffPreviewHandler] Preview failed:', error);

      const errorMsg = `Diff 预览失败: ${error.message || 'Unknown error'}`;
      this.context.vscode.window.showErrorMessage(errorMsg);

      this.context.eventBus.emit('diff:preview:error', {
        error: error.message,
      });
    }
  }
}

