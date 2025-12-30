"use strict";
/**
 * Chat 流式服务单元测试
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
const chat_stream_service_1 = require("../../../../src/features/chat/services/chat-stream-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('ChatStreamService', () => {
    let service;
    let mockContext;
    let mockLocalServiceClient;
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
        // Mock Local Service Client
        mockLocalServiceClient = {
            chatStream: jest.fn(),
        };
        injector.register('local-service-client', mockLocalServiceClient);
        service = new chat_stream_service_1.ChatStreamService(mockContext);
    });
    describe('startStream', () => {
        it('应该能够启动流式响应', async () => {
            const mockStream = {
                on: jest.fn((event, callback) => {
                    if (event === 'data') {
                        setTimeout(() => callback('chunk1'), 10);
                        setTimeout(() => callback('chunk2'), 20);
                    }
                    return mockStream;
                }),
                close: jest.fn(),
            };
            mockLocalServiceClient.chatStream.mockResolvedValue(mockStream);
            const result = await service.startStream('session-1', {
                message: 'Hello',
            });
            expect(result).toBeDefined();
            expect(mockLocalServiceClient.chatStream).toHaveBeenCalled();
        });
        it('应该发送流式响应开始事件', async () => {
            const mockStream = {
                on: jest.fn(),
                close: jest.fn(),
            };
            mockLocalServiceClient.chatStream.mockResolvedValue(mockStream);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.startStream('session-1', {
                message: 'Hello',
            });
            expect(eventSpy).toHaveBeenCalledWith('chat:stream:started', expect.objectContaining({
                sessionId: 'session-1',
            }));
        });
        it('应该处理流式数据块', async () => {
            const chunks = [];
            const mockStream = {
                on: jest.fn((event, callback) => {
                    if (event === 'data') {
                        setTimeout(() => {
                            chunks.push('chunk1');
                            callback('chunk1');
                        }, 10);
                    }
                    return mockStream;
                }),
                close: jest.fn(),
            };
            mockLocalServiceClient.chatStream.mockResolvedValue(mockStream);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.startStream('session-1', {
                message: 'Hello',
            });
            // 等待数据块处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(eventSpy).toHaveBeenCalledWith('chat:stream:chunk', expect.objectContaining({
                sessionId: 'session-1',
            }));
        });
        it('应该在流结束时发送完成事件', async () => {
            const mockStream = {
                on: jest.fn((event, callback) => {
                    if (event === 'end') {
                        setTimeout(() => callback(), 10);
                    }
                    return mockStream;
                }),
                close: jest.fn(),
            };
            mockLocalServiceClient.chatStream.mockResolvedValue(mockStream);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.startStream('session-1', {
                message: 'Hello',
            });
            // 等待流结束
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(eventSpy).toHaveBeenCalledWith('chat:stream:ended', expect.objectContaining({
                sessionId: 'session-1',
            }));
        });
        it('应该处理流错误', async () => {
            const mockStream = {
                on: jest.fn((event, callback) => {
                    if (event === 'error') {
                        setTimeout(() => callback(new Error('Stream error')), 10);
                    }
                    return mockStream;
                }),
                close: jest.fn(),
            };
            mockLocalServiceClient.chatStream.mockResolvedValue(mockStream);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.startStream('session-1', {
                message: 'Hello',
            });
            // 等待错误处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(eventSpy).toHaveBeenCalledWith('chat:stream:error', expect.objectContaining({
                sessionId: 'session-1',
            }));
        });
    });
    describe('appendChunk', () => {
        it('应该能够追加数据块', () => {
            service.appendChunk('session-1', 'chunk1');
            service.appendChunk('session-1', 'chunk2');
            const content = service.getStreamContent('session-1');
            expect(content).toBe('chunk1chunk2');
        });
        it('应该发送数据块追加事件', () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            service.appendChunk('session-1', 'chunk1');
            expect(eventSpy).toHaveBeenCalledWith('chat:stream:chunk', expect.objectContaining({
                sessionId: 'session-1',
                chunk: 'chunk1',
            }));
        });
    });
    describe('getStreamContent', () => {
        it('应该能够获取流式内容', () => {
            service.appendChunk('session-1', 'Hello');
            service.appendChunk('session-1', ' World');
            const content = service.getStreamContent('session-1');
            expect(content).toBe('Hello World');
        });
        it('应该在流不存在时返回空字符串', () => {
            const content = service.getStreamContent('non-existent-session');
            expect(content).toBe('');
        });
    });
    describe('stopStream', () => {
        it('应该能够停止流式响应', async () => {
            const mockStream = {
                on: jest.fn(),
                close: jest.fn(),
            };
            mockLocalServiceClient.chatStream.mockResolvedValue(mockStream);
            await service.startStream('session-1', { message: 'Hello' });
            service.stopStream('session-1');
            expect(mockStream.close).toHaveBeenCalled();
        });
        it('应该发送流停止事件', () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            service.stopStream('session-1');
            expect(eventSpy).toHaveBeenCalledWith('chat:stream:stopped', expect.objectContaining({
                sessionId: 'session-1',
            }));
        });
    });
});
//# sourceMappingURL=chat-stream-service.test.js.map