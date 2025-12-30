/**
 * Webview 消息处理器单元测试
 */

import { WebviewMessageHandler } from '../../../../src/ui/webview/webview-message-handler';
import { WebviewMessage } from '../../../../src/ui/webview/webview-base';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('WebviewMessageHandler', () => {
  let handler: WebviewMessageHandler;
  let mockContext: ModuleContext;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

    mockContext = {
      eventBus,
      injector,
      registry,
      vscode: vscode,
    };

    injector.setContext(mockContext);
    handler = new WebviewMessageHandler(mockContext);
  });

  describe('registerRoute', () => {
    it('应该能够注册消息路由', () => {
      const routeHandler = jest.fn();
      handler.registerRoute('test-message', routeHandler);

      expect(handler['routes'].has('test-message')).toBe(true);
    });

    it('应该支持设置验证要求', () => {
      const routeHandler = jest.fn();
      handler.registerRoute('test-message', routeHandler, true);

      const route = handler['routes'].get('test-message');
      expect(route?.requireValidation).toBe(true);
    });
  });

  describe('setDefaultHandler', () => {
    it('应该能够设置默认处理器', () => {
      const defaultHandler = jest.fn();
      handler.setDefaultHandler(defaultHandler);

      expect(handler['defaultHandler']).toBe(defaultHandler);
    });
  });

  describe('handle', () => {
    it('应该能够处理已注册的消息', async () => {
      const routeHandler = jest.fn().mockResolvedValue(undefined);
      handler.registerRoute('test-message', routeHandler);

      const message: WebviewMessage = { type: 'test-message' };
      const result = await handler.handle(message);

      expect(result).toBe(true);
      expect(routeHandler).toHaveBeenCalledWith(message);
    });

    it('应该验证消息格式', async () => {
      const invalidMessage = { notType: 'test' } as any;
      const result = await handler.handle(invalidMessage);

      expect(result).toBe(false);
    });

    it('应该在消息类型无效时返回 false', async () => {
      const invalidMessage = { type: 123 } as any;
      const result = await handler.handle(invalidMessage);

      expect(result).toBe(false);
    });

    it('应该在路由未找到时使用默认处理器', async () => {
      const defaultHandler = jest.fn().mockResolvedValue(undefined);
      handler.setDefaultHandler(defaultHandler);

      const message: WebviewMessage = { type: 'unknown-message' };
      const result = await handler.handle(message);

      expect(result).toBe(true);
      expect(defaultHandler).toHaveBeenCalledWith(message);
    });

    it('应该在路由未找到且无默认处理器时返回 false', async () => {
      const message: WebviewMessage = { type: 'unknown-message' };
      const result = await handler.handle(message);

      expect(result).toBe(false);
    });

    it('应该在处理器抛出错误时发送错误事件', async () => {
      const routeHandler = jest.fn().mockRejectedValue(new Error('Handler error'));
      handler.registerRoute('test-message', routeHandler);

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
      const message: WebviewMessage = { type: 'test-message' };
      const result = await handler.handle(message);

      expect(result).toBe(false);
      expect(eventSpy).toHaveBeenCalledWith('webview:error', expect.objectContaining({
        originalMessage: message,
      }));
    });

    it('应该在默认处理器抛出错误时返回 false', async () => {
      const defaultHandler = jest.fn().mockRejectedValue(new Error('Default handler error'));
      handler.setDefaultHandler(defaultHandler);

      const message: WebviewMessage = { type: 'unknown-message' };
      const result = await handler.handle(message);

      expect(result).toBe(false);
    });

    it('应该在需要验证时进行验证', async () => {
      const routeHandler = jest.fn().mockResolvedValue(undefined);
      handler.registerRoute('test-message', routeHandler, true);

      const message: WebviewMessage = { type: 'test-message' };
      const result = await handler.handle(message);

      // 验证逻辑目前总是返回 true，所以应该成功
      expect(result).toBe(true);
      expect(routeHandler).toHaveBeenCalled();
    });
  });

  describe('clear', () => {
    it('应该能够清除所有路由', () => {
      handler.registerRoute('message1', jest.fn());
      handler.registerRoute('message2', jest.fn());
      handler.setDefaultHandler(jest.fn());

      handler.clear();

      expect(handler['routes'].size).toBe(0);
      expect(handler['defaultHandler']).toBeUndefined();
    });
  });
});

