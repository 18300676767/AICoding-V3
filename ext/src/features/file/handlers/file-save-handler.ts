/**
 * 文件保存处理器
 * 
 * 处理文件保存请求
 */

import { IModule, ModuleContext } from '../../../core/types';
import { FileOperationService } from '../services/file-operation-service';
import * as vscode from 'vscode';

/**
 * 文件保存处理器
 */
export class FileSaveHandler implements IModule {
  name = 'file-save-handler';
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
      console.error('[FileSaveHandler] Failed to get file operation service:', error);
      return;
    }

    // 监听事件
    context.eventBus.on('file:handler:save', this.handleSave.bind(this));
    context.eventBus.on('file:action:save', this.handleSave.bind(this));
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理文件保存
   */
  private async handleSave(data: { filePath: string; content: string }): Promise<void> {
    if (!this.context || !this.fileOperationService) {
      return;
    }

    try {
      const { filePath, content } = data;
      if (!filePath) {
        this.context.vscode.window.showWarningMessage('文件路径不能为空');
        return;
      }

      if (content === undefined) {
        this.context.vscode.window.showWarningMessage('文件内容不能为空');
        return;
      }

      // 解析路径
      const absolutePath = this.fileOperationService.resolvePath(filePath);

      // 保存文件
      await this.fileOperationService.saveFile(absolutePath, content);

      // 发送成功事件
      this.context.eventBus.emit('file:saved', {
        filePath: absolutePath,
      });
    } catch (error: any) {
      console.error('[FileSaveHandler] Failed to save file:', error);
      
      if (this.context) {
        this.context.vscode.window.showErrorMessage(
          `保存文件失败: ${error.message || 'Unknown error'}`
        );
        
        this.context.eventBus.emit('file:error', {
          operation: 'save',
          error: error.message,
        });
      }
    }
  }
}

