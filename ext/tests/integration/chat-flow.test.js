"use strict";
/**
 * Chat 完整流程集成测试
 *
 * 测试从用户输入到流式响应完成的完整流程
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
const chat_manager_1 = require("../../src/features/chat/chat-manager");
const manager_1 = require("../../src/communication/manager");
const event_bus_1 = require("../../src/core/event-bus");
const dependency_injector_1 = require("../../src/core/dependency-injector");
const module_registry_1 = require("../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('Chat Flow Integration', () => {
    let mockContext;
    let chatManager;
    let communicationManager;
    let mockRemoteServiceClient;
    beforeEach(() => {
        const eventBus = new event_bus_1.EventBus();
        const injector = new dependency_injector_1.DependencyInjector();
        const registry = new module_registry_1.ModuleRegistry();
        mockContext = {
            eventBus,
            injector,
            registry,
            vscode: {
                ...vscode,
                window: {
                    showWarningMessage: jest.fn(),
                    showErrorMessage: jest.fn(),
                },
                workspace: {
                    workspaceFolders: [{
                            uri: { fsPath: '/workspace' },
                        }],
                },
            },
        };
        injector.setContext(mockContext);
        // Mock Remote Service Client
        mockRemoteServiceClient = {
            chatStream: jest.fn(),
            connectWebSocket: jest.fn(),
            isConnected: jest.fn().mockReturnValue(true),
        };
        injector.register('remote-service-client', mockRemoteServiceClient);
        // 初始化通信管理器
        communicationManager = new manager_1.CommunicationManager();
        injector.register('communication-manager', communicationManager);
        // 初始化 Chat 管理器
        chatManager = new chat_manager_1.ChatManager();
    });
    describe('完整 Chat 流程', () => {
        it('应该完成从输入到响应的完整流程', async () => {
            // 初始化所有组件
            await communicationManager.init(mockContext);
            await chatManager.init(mockContext);
            // 模拟流式响应
            const chunks = ['Hello', ' ', 'World', '!'];
            let chunkIndex = 0;
            mockRemoteServiceClient.chatStream.mockImplementation(async (message, onChunk) => {
                // 模拟异步流式数据
                for (const chunk of chunks) {
                    await new Promise(resolve => setTimeout(resolve, 10));
                    onChunk({
                        content: chunk,
                        done: chunkIndex === chunks.length - 1,
                        isLast: chunkIndex === chunks.length - 1,
                    });
                    chunkIndex++;
                }
            });
            // 监听事件
            const events = [];
            mockContext.eventBus.on('chat:input', (data) => events.push({ type: 'input', data }));
            mockContext.eventBus.on('chat:stream:start', (data) => events.push({ type: 'stream:start', data }));
            mockContext.eventBus.on('chat:stream:chunk', (data) => events.push({ type: 'stream:chunk', data }));
            mockContext.eventBus.on('chat:stream:end', (data) => events.push({ type: 'stream:end', data }));
            // 发送 Chat 输入
            mockContext.eventBus.emit('chat:input', {
                message: 'Hello',
                sessionId: 'session-1',
            });
            // 等待流程完成
            await new Promise(resolve => setTimeout(resolve, 200));
            // 验证流程
            expect(events.some(e => e.type === 'input')).toBe(true);
            expect(events.some(e => e.type === 'stream:start')).toBe(true);
            expect(events.some(e => e.type === 'stream:chunk')).toBe(true);
            expect(events.some(e => e.type === 'stream:end')).toBe(true);
            expect(mockRemoteServiceClient.chatStream).toHaveBeenCalled();
        });
        it('应该处理流式响应中的多个数据块', async () => {
            await communicationManager.init(mockContext);
            await chatManager.init(mockContext);
            const chunks = ['Chunk1', 'Chunk2', 'Chunk3'];
            let chunkCount = 0;
            mockRemoteServiceClient.chatStream.mockImplementation(async (message, onChunk) => {
                for (let i = 0; i < chunks.length; i++) {
                    await new Promise(resolve => setTimeout(resolve, 10));
                    onChunk({
                        content: chunks[i],
                        done: i === chunks.length - 1,
                        isLast: i === chunks.length - 1,
                    });
                    chunkCount++;
                }
            });
            const chunkEvents = [];
            mockContext.eventBus.on('chat:stream:chunk', (data) => chunkEvents.push(data));
            mockContext.eventBus.emit('chat:input', {
                message: 'Test',
                sessionId: 'session-1',
            });
            await new Promise(resolve => setTimeout(resolve, 200));
            expect(chunkEvents.length).toBeGreaterThanOrEqual(chunks.length);
        });
        it('应该处理 Chat 取消', async () => {
            await communicationManager.init(mockContext);
            await chatManager.init(mockContext);
            const cancelEvents = [];
            mockContext.eventBus.on('chat:cancelled', (data) => cancelEvents.push(data));
            mockContext.eventBus.emit('chat:cancel', {
                sessionId: 'session-1',
            });
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(cancelEvents.length).toBeGreaterThan(0);
        });
        it('应该处理 Chat 错误', async () => {
            await communicationManager.init(mockContext);
            await chatManager.init(mockContext);
            mockRemoteServiceClient.chatStream.mockRejectedValue(new Error('Network error'));
            const errorEvents = [];
            mockContext.eventBus.on('chat:error', (data) => errorEvents.push(data));
            mockContext.eventBus.emit('chat:input', {
                message: 'Test',
                sessionId: 'session-1',
            });
            await new Promise(resolve => setTimeout(resolve, 100));
            expect(errorEvents.length).toBeGreaterThan(0);
        });
    });
    describe('Chat 状态管理', () => {
        it('应该正确更新 Chat 状态', async () => {
            await communicationManager.init(mockContext);
            await chatManager.init(mockContext);
            const stateService = chatManager.getStateService();
            const chatSectionId = 'session-1';
            // 设置初始状态
            stateService.setChatState(chatSectionId, {
                status: 'processing',
                message: 'Test message',
            });
            const state = stateService.getChatState(chatSectionId);
            expect(state?.status).toBe('processing');
            expect(state?.message).toBe('Test message');
            // 更新为完成状态
            stateService.setChatState(chatSectionId, {
                status: 'completed',
            });
            const completedState = stateService.getChatState(chatSectionId);
            expect(completedState?.status).toBe('completed');
        });
        it('应该管理 Chat 历史记录', async () => {
            await communicationManager.init(mockContext);
            await chatManager.init(mockContext);
            const stateService = chatManager.getStateService();
            const chatSectionId = 'session-1';
            // 添加历史记录
            stateService.addHistoryItem(chatSectionId, {
                id: 'item-1',
                chatSectionId,
                entity: 'USER',
                markdownText: 'User message',
                timestamp: Date.now(),
            });
            stateService.addHistoryItem(chatSectionId, {
                id: 'item-2',
                chatSectionId,
                entity: 'ASSISTANT',
                markdownText: 'Assistant response',
                timestamp: Date.now(),
            });
            const history = stateService.getHistory(chatSectionId);
            expect(history).toHaveLength(2);
            expect(history[0].entity).toBe('USER');
            expect(history[1].entity).toBe('ASSISTANT');
        });
    });
});
//# sourceMappingURL=chat-flow.test.js.map