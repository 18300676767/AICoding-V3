/**
 * Webview 基类
 * 
 * 提供通用的 Webview 功能，包括：
 * - 资源管理
 * - 消息处理
 * - 生命周期管理
 */

import { ModuleContext } from '../../core/types';
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

/**
 * Webview 消息类型
 */
export interface WebviewMessage {
  type: string;
  [key: string]: any;
}

/**
 * Webview 消息处理器类型
 */
export type WebviewMessageHandler = (message: WebviewMessage) => Promise<void> | void;

/**
 * Webview 基类
 */
export abstract class WebviewBase {
  protected context: ModuleContext;
  protected extensionUri: vscode.Uri;
  protected messageHandlers: Map<string, WebviewMessageHandler> = new Map();
  protected disposables: vscode.Disposable[] = [];

  constructor(context: ModuleContext, extensionUri: vscode.Uri) {
    this.context = context;
    this.extensionUri = extensionUri;
  }

  /**
   * 获取 Webview 实例（子类必须实现）
   */
  protected abstract getWebview(): vscode.Webview | undefined;

  /**
   * 获取 Webview 内容（子类必须实现）
   */
  public abstract getWebviewContent(): string | Promise<string>;

  /**
   * 注册消息处理器
   * @param messageType 消息类型
   * @param handler 处理器函数
   */
  protected registerMessageHandler(
    messageType: string,
    handler: WebviewMessageHandler
  ): void {
    this.messageHandlers.set(messageType, handler);
  }

  /**
   * 处理来自 Webview 的消息
   * @param message 消息对象
   */
  public async handleMessage(message: WebviewMessage): Promise<boolean> {
    const handler = this.messageHandlers.get(message.type);
    if (handler) {
      try {
        await handler(message);
        return true;
      } catch (error) {
        console.error(`[WebviewBase] Error handling message ${message.type}:`, error);
        return false;
      }
    }
    return false;
  }

  /**
   * 发送消息到 Webview
   * @param message 消息对象
   */
  public postMessage(message: WebviewMessage): void {
    const webview = this.getWebview();
    if (webview) {
      webview.postMessage(message);
    }
  }

  /**
   * 获取资源 URI
   * @param relativePath 相对路径
   * @returns 资源 URI
   */
  protected getResourceUri(relativePath: string): vscode.Uri {
    return vscode.Uri.joinPath(this.extensionUri, relativePath);
  }

  /**
   * 获取 Webview 资源 URI（转换为 vscode-resource 格式）
   * @param relativePath 相对路径
   * @returns Webview 资源 URI
   */
  protected getWebviewUri(relativePath: string): vscode.Uri {
    const resourceUri = this.getResourceUri(relativePath);
    const webview = this.getWebview();
    return webview ? webview.asWebviewUri(resourceUri) : resourceUri;
  }

  /**
   * 读取文件内容
   * @param relativePath 相对路径
   * @returns 文件内容
   */
  protected async readFile(relativePath: string): Promise<string> {
    const filePath = path.join(this.extensionUri.fsPath, relativePath);
    return fs.promises.readFile(filePath, 'utf-8');
  }

  /**
   * 获取 HTML 模板
   * @param templatePath 模板路径
   * @param variables 模板变量
   * @returns HTML 内容
   */
  protected async getHtmlTemplate(
    templatePath: string,
    variables: Record<string, string> = {}
  ): Promise<string> {
    let html = await this.readFile(templatePath);

    // 替换变量
    for (const [key, value] of Object.entries(variables)) {
      html = html.replace(new RegExp(`{{${key}}}`, 'g'), value);
    }

    // 替换资源 URI
    const webview = this.getWebview();
    if (webview) {
      // 等待重新实现会话管理页面
      
      // 替换 CSP nonce
      const nonce = this.getNonce();
      html = html.replace(/{{nonce}}/g, nonce);

      // 替换 CSP source
      html = html.replace(/{{cspSource}}/g, webview.cspSource);
    }

    return html;
  }

  /**
   * 生成随机 nonce（用于 CSP）
   * @returns nonce 字符串
   */
  protected getNonce(): string {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
      text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
  }

  /**
   * 更新 Webview 内容
   */
  protected async updateWebview(): Promise<void> {
    const webview = this.getWebview();
    if (webview) {
      const content = this.getWebviewContent();
      webview.html = typeof content === 'string' ? content : await content;
    }
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.disposables.forEach(d => d.dispose());
    this.disposables = [];
    this.messageHandlers.clear();
  }
}

