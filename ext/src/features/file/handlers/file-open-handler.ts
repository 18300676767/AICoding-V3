/**
 * 文件打开处理器
 * 
 * 处理文件打开请求
 */

import { IModule, ModuleContext } from '../../../core/types';
import { FileOperationService } from '../services/file-operation-service';
import * as vscode from 'vscode';

/**
 * 文件打开处理器
 */
export class FileOpenHandler implements IModule {
  name = 'file-open-handler';
  version = '1.0.0';
  dependencies = ['file-operation-service'];

  private context: ModuleContext | null = null;
  private fileOperationService: FileOperationService | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 获取文件操作服务
    try {
      this.fileOperationService = context.injector.get<FileOperationService>(
        'file-operation-service'
      );
    } catch (error) {
      console.error('[FileOpenHandler] Failed to get file operation service:', error);
      return;
    }

    // 监听事件
    context.eventBus.on('file:handler:open', this.handleOpen.bind(this));
    context.eventBus.on('file:action:open', this.handleOpen.bind(this));
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理文件打开
   */
  private async handleOpen(data: { filePath: string }): Promise<void> {
    if (!this.context || !this.fileOperationService) {
      return;
    }

    try {
      const filePath = data.filePath;
      if (!filePath) {
        this.context.vscode.window.showWarningMessage('文件路径不能为空');
        return;
      }

      // 解析路径
      const absolutePath = this.fileOperationService.resolvePath(filePath);

      // 打开文件
      await this.fileOperationService.openFile(absolutePath);

      // 发送成功事件
      this.context.eventBus.emit('file:opened', {
        filePath: absolutePath,
      });
    } catch (error: any) {
      console.error('[FileOpenHandler] Failed to open file:', error);
      
      if (this.context) {
        this.context.vscode.window.showErrorMessage(
          `打开文件失败: ${error.message || 'Unknown error'}`
        );
        
        this.context.eventBus.emit('file:error', {
          operation: 'open',
          error: error.message,
        });
      }
    }
  }
}

