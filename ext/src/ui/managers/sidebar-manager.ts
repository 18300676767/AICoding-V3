/**
 * Sidebar 管理器
 * 
 * 管理侧边栏视图的创建、生命周期和消息处理
 */

import { IModule, ModuleContext } from '../../core/types';
import { SidebarWebviewProvider } from '../providers/sidebar-webview-provider';
import * as vscode from 'vscode';

/**
 * Sidebar 管理器类
 */
export class SidebarManager implements IModule {
  name = 'sidebar-manager';
  version = '1.0.0';

  private context: ModuleContext | null = null;
  private provider: SidebarWebviewProvider | null = null;
  private disposable: vscode.Disposable | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    if (!context.extensionContext) {
      throw new Error('ExtensionContext is required for SidebarManager');
    }

    // 创建侧边栏视图提供者
    this.provider = new SidebarWebviewProvider(context);

    // 注册侧边栏视图
    this.disposable = context.vscode.window.registerWebviewViewProvider(
      SidebarWebviewProvider.viewType,
      this.provider,
      {
        webviewOptions: {
          retainContextWhenHidden: true,
        },
      }
    );

    // 注册到扩展上下文
    context.extensionContext.subscriptions.push(this.disposable);

    // 监听事件
    context.eventBus.on('ui:sidebar:show', () => this.show());
    context.eventBus.on('ui:sidebar:hide', () => this.hide());
    context.eventBus.on('ui:sidebar:message', (data) => this.sendMessage(data));

    console.log('[SidebarManager] Sidebar manager initialized');
  }

  async destroy(): Promise<void> {
    if (this.disposable) {
      this.disposable.dispose();
      this.disposable = null;
    }

    if (this.provider) {
      this.provider.dispose();
      this.provider = null;
    }
  }

  /**
   * 显示侧边栏
   */
  show(): void {
    if (!this.context) {
      return;
    }

    this.context.vscode.commands.executeCommand(
      `${SidebarWebviewProvider.viewType}.focus`
    );
  }

  /**
   * 隐藏侧边栏
   */
  hide(): void {
    // VS Code 没有直接隐藏侧边栏的 API
    // 可以通过命令切换侧边栏可见性
    if (this.context) {
      this.context.vscode.commands.executeCommand('workbench.action.toggleSidebarVisibility');
    }
  }

  /**
   * 发送消息到侧边栏
   * @param message 消息对象
   */
  sendMessage(message: any): void {
    if (this.provider) {
      this.provider.postMessage(message);
    }
  }

  /**
   * 获取侧边栏提供者
   * @returns 侧边栏提供者
   */
  getProvider(): SidebarWebviewProvider | null {
    return this.provider;
  }
}

