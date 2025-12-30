/**
 * File 管理器
 * 
 * 协调文件功能的所有组件
 */

import { IModule, ModuleContext } from '../../core/types';

/**
 * File 管理器类
 */
export class FileManager implements IModule {
  name = 'file-manager';
  version = '1.0.0';

  private context: ModuleContext | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 注册命令
    const createResourceCommand = context.vscode.commands.registerCommand(
      'aicoding.createResource',
      () => {
        context.eventBus.emit('file:create', {});
      }
    );

    // 注册到扩展上下文
    if (context.extensionContext) {
      context.extensionContext.subscriptions.push(createResourceCommand);
    }

    // 监听文件相关事件
    context.eventBus.on('file:open', this.handleFileOpen.bind(this));
    context.eventBus.on('file:save', this.handleFileSave.bind(this));
    context.eventBus.on('file:read', this.handleFileRead.bind(this));
    context.eventBus.on('file:list', this.handleFileList.bind(this));
    context.eventBus.on('file:create', this.handleFileCreate.bind(this));
    context.eventBus.on('file:delete', this.handleFileDelete.bind(this));

    console.log('[FileManager] File manager initialized');
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理文件打开
   */
  private async handleFileOpen(data: any): Promise<void> {
    if (!this.context) {
      return;
    }
    this.context.eventBus.emit('file:handler:open', data);
  }

  /**
   * 处理文件保存
   */
  private async handleFileSave(data: any): Promise<void> {
    if (!this.context) {
      return;
    }
    this.context.eventBus.emit('file:handler:save', data);
  }

  /**
   * 处理文件读取
   */
  private async handleFileRead(data: any): Promise<void> {
    if (!this.context) {
      return;
    }
    this.context.eventBus.emit('file:handler:read', data);
  }

  /**
   * 处理文件列表
   */
  private async handleFileList(data: any): Promise<void> {
    if (!this.context) {
      return;
    }
    this.context.eventBus.emit('file:handler:list', data);
  }

  /**
   * 处理文件创建
   */
  private async handleFileCreate(data: any): Promise<void> {
    if (!this.context) {
      return;
    }
    this.context.eventBus.emit('file:handler:create', data);
  }

  /**
   * 处理文件删除
   */
  private async handleFileDelete(data: any): Promise<void> {
    if (!this.context) {
      return;
    }
    this.context.eventBus.emit('file:handler:delete', data);
  }
}

