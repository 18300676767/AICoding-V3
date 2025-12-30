/**
 * Panel Webview 提供者
 * 
 * 实现面板 Webview 的提供者
 */

import { ModuleContext } from '../../core/types';
import { WebviewBase, WebviewMessage } from '../webview/webview-base';
import { WebviewMessageRouter } from '../webview/webview-message-handler';
import { ChatStreamEventHandler, IWebviewMessageSender } from '../handlers/chat-stream-event-handler';
import * as vscode from 'vscode';

/**
 * Panel Webview 提供者类
 */
export class PanelWebviewProvider implements IWebviewMessageSender {
  public static readonly viewType = 'aicodingPanel';

  private context: ModuleContext;
  private extensionUri: vscode.Uri;
  private _panel: vscode.WebviewPanel | undefined;
  private webviewBase: PanelWebviewBase;
  private messageHandler: WebviewMessageRouter;
  private streamEventHandler: ChatStreamEventHandler;

  constructor(context: ModuleContext, extensionUri: vscode.Uri) {
    this.context = context;
    this.extensionUri = extensionUri;
    this.webviewBase = new PanelWebviewBase(context, extensionUri);
    this.messageHandler = new WebviewMessageRouter(context);
    
    // 创建流式事件处理器（延迟初始化，需要messageSender）
    this.streamEventHandler = new ChatStreamEventHandler(context);

    // 注册消息路由
    this.registerMessageRoutes();
  }

  /**
   * 创建面板
   */
  public async create(): Promise<void> {
    // 如果已有面板，显示它
    if (this._panel) {
      this._panel.reveal(vscode.ViewColumn.Beside, true);
      return;
    }

    // 创建新面板
    this._panel = this.context.vscode.window.createWebviewPanel(
      PanelWebviewProvider.viewType,
      'AI Coding',
      {
        viewColumn: vscode.ViewColumn.Beside,
        preserveFocus: false, // 不保留焦点，确保面板显示
      },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          this.extensionUri,
          vscode.Uri.joinPath(this.extensionUri, 'media'),
        ],
      }
    );

    // 设置内容
    this.webviewBase.setWebview(this._panel.webview);
    this._panel.webview.html = await this.webviewBase.getWebviewContent();

    // 锁定编辑器组（防止意外关闭）
    this.lockEditorGroup();

    // 监听消息
    this._panel.webview.onDidReceiveMessage(
      async (message) => {
        console.log('[PanelWebviewProvider] Received message from webview:', message);
        const handled = await this.messageHandler.handle(message);
        if (!handled) {
          console.log('[PanelWebviewProvider] Message not handled by router, forwarding to WebviewBase');
          // 转发到 WebviewBase 处理
          await this.webviewBase.handleMessage(message);
        } else {
          console.log('[PanelWebviewProvider] Message handled by router');
        }
      },
      null,
      this.context.extensionContext?.subscriptions || []
    );

    // 监听面板关闭
    this._panel.onDidDispose(
      () => {
        this.dispose();
      },
      null,
      this.context.extensionContext?.subscriptions || []
    );

    // 发送就绪状态
    this.webviewBase.postMessage({ type: 'WEBVIEW_INITIALIZED' });

    // 初始化流式事件处理器（传入messageSender）
    this.streamEventHandler.init(this);

    // 锁定编辑器组（防止意外关闭）
    this.lockEditorGroup();
  }

  /**
   * 锁定编辑器组（通过监听关闭事件实现）
   */
  private lockEditorGroup(): void {
    if (!this._panel) {
      return;
    }

    try {
      // 监听编辑器组标签页变化事件
      // 如果面板被关闭，根据配置决定是否重新打开
      const disposable = this.context.vscode.window.tabGroups.onDidChangeTabs((e) => {
        const closedTabs = e.closed;
        const panelWasClosed = closedTabs.some(tab => {
          if (tab.input instanceof vscode.TabInputWebview) {
            const webviewInput = tab.input as vscode.TabInputWebview;
            // 检查是否是我们的面板
            return webviewInput.viewType === PanelWebviewProvider.viewType;
          }
          return false;
        });
        
        if (panelWasClosed) {
          // 检查配置，如果启用了自动打开，则重新打开面板
          const autoOpen = this.context.vscode.workspace
            .getConfiguration('aicoding')
            .get<boolean>('autoOpenOnStartup', true);
          
          if (autoOpen) {
            // 延迟重新打开，给用户一个机会
            setTimeout(() => {
              // 重新创建面板
              this.create().catch(console.error);
            }, 500);
          }
        }
      });
      
      if (this.context.extensionContext) {
        this.context.extensionContext.subscriptions.push(disposable);
      }
      
      console.log('[PanelWebviewProvider] Editor group lock enabled (auto-reopen on close)');
    } catch (error) {
      console.warn('[PanelWebviewProvider] Failed to set up editor group lock:', error);
    }
  }

  /**
   * 显示面板
   */
  public reveal(): void {
    if (this._panel) {
      this._panel.reveal(vscode.ViewColumn.Beside, false); // false 表示不保留焦点，确保面板显示
    }
  }

  /**
   * 发送消息到 Webview
   * 实现 IWebviewMessageSender 接口
   * @param message 消息对象
   */
  public postMessage(message: any): void {
    if (this._panel?.webview) {
      console.log('[PanelWebviewProvider] Posting message to webview:', {
        type: message.type,
        chatSectionId: message.chatSectionId,
        historyLength: message.history?.length || 0
      });
      this._panel.webview.postMessage(message);
    } else {
      console.warn('[PanelWebviewProvider] Panel webview not available, message not sent:', message);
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
        console.log('[PanelWebviewProvider] CHAT_INPUT_SUBMITTED received:', message);
        // 提取消息内容（支持多种字段名：input, message, text, content）
        const messageText = message.input || message.message || message.text || message.content || '';
        if (!messageText.trim()) {
          console.warn('[PanelWebviewProvider] Empty message received, ignoring');
          return;
        }
        // 触发聊天输入事件
        this.context.eventBus.emit('chat:handler:input', {
          message: messageText,
        });
      }
    );

    // 注册聊天发送消息（新接口）
    this.messageHandler.registerRoute(
      'chat:send',
      async (message: WebviewMessage) => {
        console.log('[PanelWebviewProvider] chat:send received:', message);
        const messageText = message.message || '';
        if (!messageText.trim()) {
          console.warn('[PanelWebviewProvider] Empty message received, ignoring');
          return;
        }
        console.log('[PanelWebviewProvider] Emitting chat:handler:input event with message:', messageText);
        try {
          // 触发聊天输入事件
          this.context.eventBus.emit('chat:handler:input', {
            message: messageText,
          });
          console.log('[PanelWebviewProvider] chat:handler:input event emitted successfully');
        } catch (error) {
          console.error('[PanelWebviewProvider] Error emitting chat:handler:input event:', error);
        }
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
    if (this._panel) {
      this._panel.dispose();
      this._panel = undefined;
    }

    this.webviewBase.dispose();
    this.messageHandler.clear();
    this.streamEventHandler.dispose();
  }
}

/**
 * Panel Webview 基类（内部使用）
 */
class PanelWebviewBase extends WebviewBase {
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
    const webview = this.getWebview();
    if (!webview) {
      throw new Error('Webview is not set');
    }

    const bundleUri = this.getWebviewUri('media/aicoding/dist/bundle.js');
    const nonce = this.getNonce();
    
    return `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; img-src ${webview.cspSource} https: data: vscode-resource:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src ${webview.cspSource} https: data:; connect-src ${webview.cspSource} https: vscode-resource:;">
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>AI Coding</title>
    <style>
      body {
        margin: 0;
        padding: 0;
        font-family: var(--vscode-font-family);
        font-size: var(--vscode-font-size);
        color: var(--vscode-foreground);
        background-color: var(--vscode-editor-background);
      }
      #root {
        width: 100%;
        height: 100vh;
        overflow: hidden;
      }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script nonce="${nonce}" src="${bundleUri}"></script>
  </body>
</html>`;
  }
}

