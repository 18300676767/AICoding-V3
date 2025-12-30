"use strict";
/**
 * Chat 管理器单元测试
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
const chat_manager_1 = require("../../../../src/features/chat/chat-manager");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('ChatManager', () => {
    let manager;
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
        manager = new chat_manager_1.ChatManager();
    });
    describe('init', () => {
        it('应该能够初始化 Chat 管理器', async () => {
            await manager.init(mockContext);
            const streamService = manager.getStreamService();
            expect(streamService).toBeDefined();
            const stateService = manager.getStateService();
            expect(stateService).toBeDefined();
        });
        it('应该注册服务到依赖注入容器', async () => {
            await manager.init(mockContext);
            expect(mockContext.injector.has('chat-stream-service')).toBe(true);
            expect(mockContext.injector.has('chat-state-service')).toBe(true);
        });
        it('应该监听 Chat 相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('chat:input', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('chat:stream:start', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('chat:stream:chunk', expect.any(Function));
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 Chat 管理器', async () => {
            await manager.init(mockContext);
            await manager.destroy();
            // 验证没有抛出错误
            expect(() => manager.destroy()).not.toThrow();
        });
    });
    describe('事件处理', () => {
        beforeEach(async () => {
            await manager.init(mockContext);
        });
        it('应该处理 Chat 输入事件', async () => {
            const inputHandler = manager.getInputHandler();
            const handleSpy = jest.spyOn(inputHandler, 'handle');
            mockContext.eventBus.emit('chat:input', {
                message: 'Hello',
                sessionId: 'session-1',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(handleSpy).toHaveBeenCalled();
        });
        it('应该处理流式响应开始事件', async () => {
            const streamService = manager.getStreamService();
            const startSpy = jest.spyOn(streamService, 'startStream');
            mockContext.eventBus.emit('chat:stream:start', {
                sessionId: 'session-1',
                requestId: 'request-1',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(startSpy).toHaveBeenCalled();
        });
        it('应该处理流式响应块事件', async () => {
            const streamService = manager.getStreamService();
            const appendSpy = jest.spyOn(streamService, 'appendChunk');
            mockContext.eventBus.emit('chat:stream:chunk', {
                sessionId: 'session-1',
                chunk: 'Hello',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(appendSpy).toHaveBeenCalled();
        });
    });
    describe('getStreamService', () => {
        it('应该返回 Chat 流式服务', async () => {
            await manager.init(mockContext);
            const streamService = manager.getStreamService();
            expect(streamService).toBeDefined();
        });
    });
    describe('getStateService', () => {
        it('应该返回 Chat 状态服务', async () => {
            await manager.init(mockContext);
            const stateService = manager.getStateService();
            expect(stateService).toBeDefined();
        });
    });
    describe('getInputHandler', () => {
        it('应该返回 Chat 输入处理器', async () => {
            await manager.init(mockContext);
            const inputHandler = manager.getInputHandler();
            expect(inputHandler).toBeDefined();
        });
    });
});
//# sourceMappingURL=chat-manager.test.js.map