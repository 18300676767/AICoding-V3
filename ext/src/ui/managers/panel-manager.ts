/**
 * Panel 管理器
 * 
 * 管理面板视图的创建、生命周期和消息处理
 */

import { IModule, ModuleContext } from '../../core/types';
import { PanelWebviewProvider } from '../providers/panel-webview-provider';
import * as vscode from 'vscode';

/**
 * Panel 管理器类
 */
export class PanelManager implements IModule {
  name = 'panel-manager';
  version = '1.0.0';

  private context: ModuleContext | null = null;
  private currentPanel: PanelWebviewProvider | null = null;
  private disposables: vscode.Disposable[] = [];

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 注册命令
    const openCommand = context.vscode.commands.registerCommand(
      'aicoding.openPanel',
      () => this.createOrShow().catch(console.error)
    );

    this.disposables.push(openCommand);

    // 注册到扩展上下文
    if (context.extensionContext) {
      context.extensionContext.subscriptions.push(...this.disposables);
    }

    // 监听事件
    context.eventBus.on('ui:panel:show', () => this.createOrShow().catch(console.error));
    context.eventBus.on('ui:panel:hide', () => this.close());
    context.eventBus.on('ui:panel:message', (data) => this.sendMessage(data));

    // 检查是否需要在启动时自动打开面板
    const autoOpen = context.vscode.workspace.getConfiguration('aicoding').get<boolean>('autoOpenOnStartup', true);
    if (autoOpen) {
      // 延迟一点时间，确保 VS Code 完全启动
      setTimeout(() => {
        this.createOrShow().catch(console.error);
      }, 1000);
    }

    console.log('[PanelManager] Panel manager initialized');
  }

  async destroy(): Promise<void> {
    this.disposables.forEach(d => d.dispose());
    this.disposables = [];

    if (this.currentPanel) {
      this.currentPanel.dispose();
      this.currentPanel = null;
    }
  }

  /**
   * 创建或显示面板
   */
  async createOrShow(): Promise<void> {
    if (!this.context) {
      return;
    }

    // 如果已有面板，显示它
    if (this.currentPanel) {
      this.currentPanel.reveal();
      return;
    }

    // 创建新面板
    if (!this.context.extensionContext) {
      throw new Error('ExtensionContext is required for PanelManager');
    }

    this.currentPanel = new PanelWebviewProvider(
      this.context,
      this.context.extensionContext.extensionUri
    );
    await this.currentPanel.create();
  }

  /**
   * 关闭面板
   */
  close(): void {
    if (this.currentPanel) {
      this.currentPanel.dispose();
      this.currentPanel = null;
    }
  }

  /**
   * 发送消息到面板
   * @param message 消息对象
   */
  sendMessage(message: any): void {
    if (this.currentPanel) {
      this.currentPanel.postMessage(message);
    }
  }

  /**
   * 获取当前面板
   * @returns 当前面板
   */
  getCurrentPanel(): PanelWebviewProvider | null {
    return this.currentPanel;
  }
}

