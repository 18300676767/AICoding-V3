/**
 * Sidebar Webview 提供者
 * 
 * 实现侧边栏 Webview 视图的提供者
 */

import { ModuleContext } from '../../core/types';
import { WebviewBase, WebviewMessage } from '../webview/webview-base';
import { WebviewMessageRouter } from '../webview/webview-message-handler';
import * as vscode from 'vscode';

/**
 * Sidebar Webview 提供者类
 */
export class SidebarWebviewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'aicodingMainView';

  private context: ModuleContext;
  private extensionUri: vscode.Uri;
  private _view?: vscode.WebviewView;
  private webviewBase: SidebarWebviewBase;
  private messageHandler: WebviewMessageRouter;

  constructor(context: ModuleContext) {
    this.context = context;
    
    if (!context.extensionContext) {
      throw new Error('ExtensionContext is required for SidebarWebviewProvider');
    }

    this.extensionUri = context.extensionContext.extensionUri;
    this.webviewBase = new SidebarWebviewBase(context, this.extensionUri);
    this.messageHandler = new WebviewMessageRouter(context);

    // 注册消息路由
    this.registerMessageRoutes();
  }

  /**
   * 解析 Webview 视图
   */
  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this._view = webviewView;

    // 配置 Webview
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        this.extensionUri,
        vscode.Uri.joinPath(this.extensionUri, 'media'),
      ],
    };

    // 设置初始内容
    this.webviewBase.setWebview(webviewView.webview);
    this.webviewBase.getWebviewContent().then(html => {
      webviewView.webview.html = html;
    }).catch(error => {
      console.error('[SidebarWebviewProvider] Failed to load HTML:', error);
      webviewView.webview.html = '<html><body>Failed to load content</body></html>';
    });

    // 监听消息
    webviewView.webview.onDidReceiveMessage(
      async (message) => {
        const handled = await this.messageHandler.handle(message);
        if (!handled) {
          // 转发到 WebviewBase 处理
          await this.webviewBase.handleMessage(message);
        }
      },
      null,
      this.context.extensionContext?.subscriptions || []
    );

    // 监听可见性变化
    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        this.context.eventBus.emit('ui:sidebar:visible');
        // 发送就绪状态
        this.webviewBase.postMessage({ type: 'WEBVIEW_INITIALIZED' });
      } else {
        this.context.eventBus.emit('ui:sidebar:hidden');
      }
    });

    // 如果视图当前不可见，尝试显示它
    if (!webviewView.visible) {
      webviewView.show?.(true);
    }
  }

  /**
   * 发送消息到 Webview
   * @param message 消息对象
   */
  public postMessage(message: any): void {
    if (this._view?.webview) {
      this._view.webview.postMessage(message);
    }
  }

  /**
   * 注册消息路由
   */
  private registerMessageRoutes(): void {
    // 注册聊天相关消息
    this.messageHandler.registerRoute(
      'CHAT_INPUT_SUBMITTED',
      async (message: WebviewMessage) => {
        console.log('[SidebarWebviewProvider] CHAT_INPUT_SUBMITTED received:', message);
        // 提取消息内容（支持多种字段名：input, message, text, content）
        const messageText = message.input || message.message || message.text || message.content || '';
        if (!messageText.trim()) {
          console.warn('[SidebarWebviewProvider] Empty message received, ignoring');
          return;
        }
        
        const chatData = {
          message: messageText,
          context: message.context,
          isQuickQuestion: message.isQuickQuestion || false,
          chatSectionId: message.chatSectionId,
        };
        console.log('[SidebarWebviewProvider] Emitting chat:input event with data:', chatData);
        this.context.eventBus.emit('chat:input', chatData);
      }
    );

    // 注册取消聊天消息
    this.messageHandler.registerRoute(
      'CANCEL_CHAT_REQUEST',
      async (_message: WebviewMessage) => {
        this.context.eventBus.emit('chat:cancel', {});
      }
    );

    // 注册文件打开消息
    this.messageHandler.registerRoute(
      'OPEN_FILE_IN_EDITOR',
      async (message: WebviewMessage) => {
        this.context.eventBus.emit('file:action:open', message);
      }
    );

    // 注册工作区变更应用消息
    this.messageHandler.registerRoute(
      'APPLY_WORKSPACE_CHANGE',
      async (message: WebviewMessage) => {
        this.context.eventBus.emit('diff:action:apply', message);
      }
    );

    // 注册工作区变更拒绝消息
    this.messageHandler.registerRoute(
      'REJECT_WORKSPACE_CHANGE',
      async (message: WebviewMessage) => {
        this.context.eventBus.emit('diff:action:reject', message);
      }
    );
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.webviewBase.dispose();
    this.messageHandler.clear();
  }
}

/**
 * Sidebar Webview 基类（内部使用）
 */
class SidebarWebviewBase extends WebviewBase {
  private webview?: vscode.Webview;

  constructor(context: ModuleContext, extensionUri: vscode.Uri) {
    super(context, extensionUri);
  }

  setWebview(webview: vscode.Webview): void {
    this.webview = webview;
  }

  protected getWebview(): vscode.Webview | undefined {
    return this.webview;
  }

  public async getWebviewContent(): Promise<string> {
    // 等待重新实现会话管理页面
    const webview = this.getWebview();
    if (!webview) {
      throw new Error('Webview is not set');
    }

    const nonce = this.getNonce();
    
    return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; img-src ${webview.cspSource} https: data: vscode-resource:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src ${webview.cspSource} https: data:; connect-src ${webview.cspSource} https: vscode-resource:;">
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>AI Coding</title>
  </head>
  <body>
    <div id="chat-root">会话管理页面待重新实现</div>
  </body>
</html>`;
  }
}

