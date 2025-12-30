"use strict";
/**
 * Chat 输入处理器单元测试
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
const chat_input_handler_1 = require("../../../../src/features/chat/handlers/chat-input-handler");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('ChatInputHandler', () => {
    let handler;
    let mockContext;
    let mockStreamService;
    let mockStateService;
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
        // Mock services
        mockStreamService = {
            startStream: jest.fn(),
        };
        mockStateService = {
            createSession: jest.fn().mockReturnValue('session-1'),
            getActiveSession: jest.fn().mockReturnValue({ id: 'session-1' }),
            addMessage: jest.fn(),
        };
        injector.register('chat-stream-service', mockStreamService);
        injector.register('chat-state-service', mockStateService);
        handler = new chat_input_handler_1.ChatInputHandler(mockContext);
    });
    describe('handle', () => {
        it('应该能够处理 Chat 输入', async () => {
            const mockAbortController = {
                signal: { aborted: false },
                abort: jest.fn(),
            };
            mockStreamService.startStream.mockResolvedValue(mockAbortController);
            await handler.handle({
                message: 'Hello',
                sessionId: 'session-1',
            });
            expect(mockStreamService.startStream).toHaveBeenCalledWith('session-1', expect.objectContaining({
                message: 'Hello',
            }));
        });
        it('应该添加用户消息到会话', async () => {
            const mockAbortController = {
                signal: { aborted: false },
                abort: jest.fn(),
            };
            mockStreamService.startStream.mockResolvedValue(mockAbortController);
            await handler.handle({
                message: 'Hello',
                sessionId: 'session-1',
            });
            expect(mockStateService.addMessage).toHaveBeenCalledWith('session-1', expect.objectContaining({
                role: 'user',
                content: 'Hello',
            }));
        });
        it('应该在会话不存在时创建新会话', async () => {
            mockStateService.getActiveSession.mockReturnValue(undefined);
            const mockAbortController = {
                signal: { aborted: false },
                abort: jest.fn(),
            };
            mockStreamService.startStream.mockResolvedValue(mockAbortController);
            await handler.handle({
                message: 'Hello',
            });
            expect(mockStateService.createSession).toHaveBeenCalled();
        });
        it('应该能够中止流式响应', async () => {
            const mockAbortController = {
                signal: { aborted: false },
                abort: jest.fn(),
            };
            mockStreamService.startStream.mockResolvedValue(mockAbortController);
            await handler.handle({
                message: 'Hello',
                sessionId: 'session-1',
            });
            handler.abort('session-1');
            expect(mockAbortController.abort).toHaveBeenCalled();
        });
        it('应该发送输入处理事件', async () => {
            const mockAbortController = {
                signal: { aborted: false },
                abort: jest.fn(),
            };
            mockStreamService.startStream.mockResolvedValue(mockAbortController);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler.handle({
                message: 'Hello',
                sessionId: 'session-1',
            });
            expect(eventSpy).toHaveBeenCalledWith('chat:input:processed', expect.objectContaining({
                sessionId: 'session-1',
            }));
        });
    });
    describe('abort', () => {
        it('应该能够中止流式响应', async () => {
            const mockAbortController = {
                signal: { aborted: false },
                abort: jest.fn(),
            };
            mockStreamService.startStream.mockResolvedValue(mockAbortController);
            await handler.handle({
                message: 'Hello',
                sessionId: 'session-1',
            });
            handler.abort('session-1');
            expect(mockAbortController.abort).toHaveBeenCalled();
        });
        it('应该在流不存在时不抛出错误', () => {
            expect(() => {
                handler.abort('non-existent-session');
            }).not.toThrow();
        });
    });
});
//# sourceMappingURL=chat-input-handler.test.js.map