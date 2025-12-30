"use strict";
/**
 * Webview 消息处理器单元测试
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const webview_message_handler_1 = require("../../../../src/ui/webview/webview-message-handler");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('WebviewMessageHandler', () => {
    let handler;
    let mockContext;
    beforeEach(() => {
        const eventBus = new event_bus_1.EventBus();
        const injector = new dependency_injector_1.DependencyInjector();
        const registry = new module_registry_1.ModuleRegistry();
        mockContext = {
            eventBus,
            injector,
            registry,
            vscode: vscode,
        };
        injector.setContext(mockContext);
        handler = new webview_message_handler_1.WebviewMessageHandler(mockContext);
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
            const message = { type: 'test-message' };
            const result = await handler.handle(message);
            expect(result).toBe(true);
            expect(routeHandler).toHaveBeenCalledWith(message);
        });
        it('应该验证消息格式', async () => {
            const invalidMessage = { notType: 'test' };
            const result = await handler.handle(invalidMessage);
            expect(result).toBe(false);
        });
        it('应该在消息类型无效时返回 false', async () => {
            const invalidMessage = { type: 123 };
            const result = await handler.handle(invalidMessage);
            expect(result).toBe(false);
        });
        it('应该在路由未找到时使用默认处理器', async () => {
            const defaultHandler = jest.fn().mockResolvedValue(undefined);
            handler.setDefaultHandler(defaultHandler);
            const message = { type: 'unknown-message' };
            const result = await handler.handle(message);
            expect(result).toBe(true);
            expect(defaultHandler).toHaveBeenCalledWith(message);
        });
        it('应该在路由未找到且无默认处理器时返回 false', async () => {
            const message = { type: 'unknown-message' };
            const result = await handler.handle(message);
            expect(result).toBe(false);
        });
        it('应该在处理器抛出错误时发送错误事件', async () => {
            const routeHandler = jest.fn().mockRejectedValue(new Error('Handler error'));
            handler.registerRoute('test-message', routeHandler);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            const message = { type: 'test-message' };
            const result = await handler.handle(message);
            expect(result).toBe(false);
            expect(eventSpy).toHaveBeenCalledWith('webview:error', expect.objectContaining({
                originalMessage: message,
            }));
        });
        it('应该在默认处理器抛出错误时返回 false', async () => {
            const defaultHandler = jest.fn().mockRejectedValue(new Error('Default handler error'));
            handler.setDefaultHandler(defaultHandler);
            const message = { type: 'unknown-message' };
            const result = await handler.handle(message);
            expect(result).toBe(false);
        });
        it('应该在需要验证时进行验证', async () => {
            const routeHandler = jest.fn().mockResolvedValue(undefined);
            handler.registerRoute('test-message', routeHandler, true);
            const message = { type: 'test-message' };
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
//# sourceMappingURL=webview-message-handler.test.js.map