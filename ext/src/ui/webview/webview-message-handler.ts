/**
 * Webview 消息处理器
 * 
 * 统一处理来自 Webview 的消息，提供路由和验证功能
 */

import { ModuleContext } from '../../core/types';
import { WebviewMessage, WebviewMessageHandler as WebviewMessageHandlerType } from './webview-base';
import * as vscode from 'vscode';

/**
 * 消息路由规则
 */
interface MessageRoute {
  /** 消息类型 */
  type: string;
  
  /** 处理器 */
  handler: WebviewMessageHandlerType;
  
  /** 是否需要验证 */
  requireValidation?: boolean;
}

/**
 * Webview 消息路由器类
 */
export class WebviewMessageRouter {
  private context: ModuleContext;
  private routes: Map<string, MessageRoute> = new Map();
  private defaultHandler?: WebviewMessageHandlerType;

  constructor(context: ModuleContext) {
    this.context = context;
  }

  /**
   * 注册消息路由
   * @param type 消息类型
   * @param handler 处理器函数
   * @param requireValidation 是否需要验证
   */
  registerRoute(
    type: string,
    handler: WebviewMessageHandlerType,
    requireValidation: boolean = false
  ): void {
    this.routes.set(type, {
      type,
      handler,
      requireValidation,
    });
  }

  /**
   * 设置默认处理器
   * @param handler 处理器函数
   */
  setDefaultHandler(handler: WebviewMessageHandlerType): void {
    this.defaultHandler = handler;
  }

  /**
   * 处理消息
   * @param message 消息对象
   * @returns 是否已处理
   */
  async handle(message: WebviewMessage): Promise<boolean> {
    // 验证消息格式
    if (!this.validateMessage(message)) {
      console.warn('[WebviewMessageHandler] Invalid message format:', message);
      return false;
    }

    // 查找路由
    const route = this.routes.get(message.type);
    if (route) {
      // 如果需要验证，进行额外验证
      if (route.requireValidation && !this.validateRoute(message, route)) {
        console.warn('[WebviewMessageHandler] Message validation failed:', message);
        return false;
      }

      try {
        const result = route.handler(message);
        if (result instanceof Promise) {
          await result;
        }
        return true;
      } catch (error) {
        console.error(`[WebviewMessageHandler] Error handling message ${message.type}:`, error);
        this.sendError(message, error);
        return false;
      }
    }

    // 使用默认处理器
    if (this.defaultHandler) {
      try {
        const result = this.defaultHandler(message);
        if (result instanceof Promise) {
          await result;
        }
        return true;
      } catch (error) {
        console.error('[WebviewMessageHandler] Error in default handler:', error);
        return false;
      }
    }

    // 未找到处理器
    console.warn('[WebviewMessageHandler] No handler for message type:', message.type);
    return false;
  }

  /**
   * 验证消息格式
   * @param message 消息对象
   * @returns 是否有效
   */
  private validateMessage(message: any): boolean {
    if (!message || typeof message !== 'object') {
      return false;
    }

    if (!message.type || typeof message.type !== 'string') {
      return false;
    }

    return true;
  }

  /**
   * 验证路由特定规则
   * @param message 消息对象
   * @param route 路由规则
   * @returns 是否有效
   */
  private validateRoute(message: WebviewMessage, route: MessageRoute): boolean {
    // 可以在这里添加特定路由的验证逻辑
    return true;
  }

  /**
   * 发送错误消息
   * @param originalMessage 原始消息
   * @param error 错误对象
   */
  private sendError(originalMessage: WebviewMessage, error: any): void {
    // 通过事件总线发送错误事件
    this.context.eventBus.emit('webview:error', {
      originalMessage,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  /**
   * 清除所有路由
   */
  clear(): void {
    this.routes.clear();
    this.defaultHandler = undefined;
  }
}

