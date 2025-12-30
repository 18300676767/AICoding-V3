/**
 * 事件总线
 * 
 * 实现发布-订阅模式，用于模块间解耦通信
 * 每个模块可以通过事件总线发送和接收事件
 */

import { EventHandler } from './types';

/**
 * 事件总线类
 * 支持同步和异步事件处理
 */
export class EventBus {
  private handlers: Map<string, Set<EventHandler>> = new Map();
  private onceHandlers: Map<string, Set<EventHandler>> = new Map();

  /**
   * 订阅事件
   * @param event 事件名称
   * @param handler 事件处理器
   */
  on(event: string, handler: EventHandler): void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler);
  }

  /**
   * 订阅事件（仅触发一次）
   * @param event 事件名称
   * @param handler 事件处理器
   */
  once(event: string, handler: EventHandler): void {
    if (!this.onceHandlers.has(event)) {
      this.onceHandlers.set(event, new Set());
    }
    this.onceHandlers.get(event)!.add(handler);
  }

  /**
   * 取消订阅
   * @param event 事件名称
   * @param handler 事件处理器（可选，不提供则移除该事件的所有处理器）
   */
  off(event: string, handler?: EventHandler): void {
    if (handler) {
      const handlers = this.handlers.get(event);
      if (handlers) {
        handlers.delete(handler);
      }
      const onceHandlers = this.onceHandlers.get(event);
      if (onceHandlers) {
        onceHandlers.delete(handler);
      }
    } else {
      this.handlers.delete(event);
      this.onceHandlers.delete(event);
    }
  }

  /**
   * 触发事件（同步）
   * @param event 事件名称
   * @param args 事件参数
   * @returns 是否有处理器被调用
   */
  emit(event: string, ...args: any[]): boolean {
    let hasHandlers = false;

    // 处理普通订阅
    const handlers = this.handlers.get(event);
    if (handlers && handlers.size > 0) {
      hasHandlers = true;
      handlers.forEach(handler => {
        try {
          handler(...args);
        } catch (error) {
          console.error(`[EventBus] Error in handler for ${event}:`, error);
        }
      });
    }

    // 处理一次性订阅
    const onceHandlers = this.onceHandlers.get(event);
    if (onceHandlers && onceHandlers.size > 0) {
      hasHandlers = true;
      const handlersToRemove = Array.from(onceHandlers);
      onceHandlers.clear();
      handlersToRemove.forEach(handler => {
        try {
          handler(...args);
        } catch (error) {
          console.error(`[EventBus] Error in once handler for ${event}:`, error);
        }
      });
    }

    return hasHandlers;
  }

  /**
   * 触发事件（异步）
   * @param event 事件名称
   * @param args 事件参数
   * @returns Promise<boolean> 是否有处理器被调用
   */
  async emitAsync(event: string, ...args: any[]): Promise<boolean> {
    let hasHandlers = false;
    const promises: Promise<void>[] = [];

    // 处理普通订阅
    const handlers = this.handlers.get(event);
    if (handlers && handlers.size > 0) {
      hasHandlers = true;
      handlers.forEach(handler => {
        promises.push(
          Promise.resolve(handler(...args)).catch(error => {
            console.error(`[EventBus] Error in async handler for ${event}:`, error);
          })
        );
      });
    }

    // 处理一次性订阅
    const onceHandlers = this.onceHandlers.get(event);
    if (onceHandlers && onceHandlers.size > 0) {
      hasHandlers = true;
      const handlersToRemove = Array.from(onceHandlers);
      onceHandlers.clear();
      handlersToRemove.forEach(handler => {
        promises.push(
          Promise.resolve(handler(...args)).catch(error => {
            console.error(`[EventBus] Error in async once handler for ${event}:`, error);
          })
        );
      });
    }

    if (promises.length > 0) {
      await Promise.all(promises);
    }

    return hasHandlers;
  }

  /**
   * 获取事件的所有处理器数量
   * @param event 事件名称
   * @returns 处理器数量
   */
  listenerCount(event: string): number {
    const handlers = this.handlers.get(event)?.size || 0;
    const onceHandlers = this.onceHandlers.get(event)?.size || 0;
    return handlers + onceHandlers;
  }

  /**
   * 获取所有事件名称
   * @returns 事件名称数组
   */
  eventNames(): string[] {
    const events = new Set<string>();
    this.handlers.forEach((_, event) => events.add(event));
    this.onceHandlers.forEach((_, event) => events.add(event));
    return Array.from(events);
  }

  /**
   * 清除所有事件监听
   */
  clear(): void {
    this.handlers.clear();
    this.onceHandlers.clear();
  }

  /**
   * 清除指定事件的所有监听
   * @param event 事件名称
   */
  clearEvent(event: string): void {
    this.handlers.delete(event);
    this.onceHandlers.delete(event);
  }
}

