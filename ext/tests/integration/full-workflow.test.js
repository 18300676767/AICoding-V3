"use strict";
/**
 * 完整工作流集成测试
 *
 * 测试端到端的完整用户操作流程，包括多个模块的协作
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
const integration_manager_1 = require("../../src/core/integration-manager");
const chat_manager_1 = require("../../src/features/chat/chat-manager");
const file_manager_1 = require("../../src/features/file/file-manager");
const diff_manager_1 = require("../../src/features/diff/diff-manager");
const todo_manager_1 = require("../../src/features/todo/todo-manager");
const event_bus_1 = require("../../src/core/event-bus");
const dependency_injector_1 = require("../../src/core/dependency-injector");
const module_registry_1 = require("../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('Full Workflow Integration', () => {
    let mockContext;
    let integrationManager;
    let mockRemoteServiceClient;
    let mockLocalServiceClient;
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
                    showTextDocument: jest.fn(),
                    showWarningMessage: jest.fn(),
                    showErrorMessage: jest.fn(),
                    showInformationMessage: jest.fn(),
                },
                commands: {
                    executeCommand: jest.fn(),
                },
                workspace: {
                    workspaceFolders: [{
                            uri: { fsPath: '/workspace' },
                        }],
                    fs: {
                        readFile: jest.fn().mockResolvedValue(Buffer.from('file content')),
                        writeFile: jest.fn().mockResolvedValue(undefined),
                    },
                },
            },
        };
        injector.setContext(mockContext);
        // Mock 服务客户端
        mockRemoteServiceClient = {
            chatStream: jest.fn(),
            connectWebSocket: jest.fn(),
            isConnected: jest.fn().mockReturnValue(true),
        };
        mockLocalServiceClient = {
            readFile: jest.fn().mockResolvedValue('file content'),
            writeFile: jest.fn().mockResolvedValue(undefined),
            previewDiff: jest.fn(),
            applyDiff: jest.fn(),
        };
        injector.register('remote-service-client', mockRemoteServiceClient);
        injector.register('local-service-client', mockLocalServiceClient);
        integrationManager = new integration_manager_1.IntegrationManager();
    });
    describe('完整用户工作流', () => {
        it('应该完成从 Chat 到文件修改的完整流程', async () => {
            // 初始化所有管理器
            await integrationManager.init(mockContext);
            const chatManager = new chat_manager_1.ChatManager();
            const fileManager = new file_manager_1.FileManager();
            const diffManager = new diff_manager_1.DiffManager();
            const todoManager = new todo_manager_1.TodoManager();
            await chatManager.init(mockContext);
            await fileManager.init(mockContext);
            await diffManager.init(mockContext);
            await todoManager.init(mockContext);
            const workflowEvents = [];
            // 监听所有关键事件
            mockContext.eventBus.on('chat:input', (data) => workflowEvents.push({ type: 'chat:input', data }));
            mockContext.eventBus.on('chat:stream:start', (data) => workflowEvents.push({ type: 'chat:stream:start', data }));
            mockContext.eventBus.on('todo:list', (data) => workflowEvents.push({ type: 'todo:list', data }));
            mockContext.eventBus.on('diff:preview:result', (data) => workflowEvents.push({ type: 'diff:preview:result', data }));
            mockContext.eventBus.on('diff:apply:result', (data) => workflowEvents.push({ type: 'diff:apply:result', data }));
            mockContext.eventBus.on('file:saved', (data) => workflowEvents.push({ type: 'file:saved', data }));
            // 步骤 1: 用户发送 Chat 消息
            mockRemoteServiceClient.chatStream.mockImplementation(async (message, onChunk) => {
                // 模拟返回 Todo 列表
                await new Promise(resolve => setTimeout(resolve, 10));
                mockContext.eventBus.emit('communication:websocket:message', {
                    type: 'todo-list',
                    data: {
                        session_id: 'session-1',
                        todos: [
                            {
                                id: 'task-1',
                                content: 'Modify file',
                                status: 'pending',
                                depends_on: [],
                                created_at: new Date().toISOString(),
                            },
                        ],
                    },
                });
                // 模拟流式响应
                onChunk({ content: 'I will help you', done: false });
                onChunk({ content: ' modify the file.', done: true, isLast: true });
            });
            mockContext.eventBus.emit('chat:input', {
                message: 'Please modify test.ts',
                sessionId: 'session-1',
            });
            await new Promise(resolve => setTimeout(resolve, 100));
            // 步骤 2: 接收 Todo 列表
            await new Promise(resolve => setTimeout(resolve, 50));
            // 步骤 3: 预览 Diff
            mockLocalServiceClient.previewDiff.mockResolvedValue({
                traceId: 'trace-1',
                preview: [
                    {
                        path: '/workspace/test.ts',
                        status: 'modified',
                        diff: 'diff content',
                    },
                ],
                conflicts: [],
            });
            mockContext.eventBus.emit('diff:preview', {
                changes: [
                    {
                        op: 'modify',
                        path: '/workspace/test.ts',
                        content: 'modified content',
                    },
                ],
            });
            await new Promise(resolve => setTimeout(resolve, 100));
            // 步骤 4: 应用 Diff
            mockLocalServiceClient.applyDiff.mockResolvedValue({
                traceId: 'trace-1',
                applied: [
                    {
                        path: '/workspace/test.ts',
                        status: 'modified',
                    },
                ],
                conflicts: [],
                warnings: [],
            });
            mockContext.eventBus.emit('diff:apply', {
                changes: [
                    {
                        op: 'modify',
                        path: '/workspace/test.ts',
                        content: 'modified content',
                    },
                ],
                chatSectionId: 'session-1',
            });
            await new Promise(resolve => setTimeout(resolve, 100));
            // 验证工作流事件
            expect(workflowEvents.some(e => e.type === 'chat:input')).toBe(true);
            expect(workflowEvents.some(e => e.type === 'chat:stream:start')).toBe(true);
            expect(workflowEvents.some(e => e.type === 'todo:list')).toBe(true);
            expect(workflowEvents.some(e => e.type === 'diff:preview:result')).toBe(true);
            expect(workflowEvents.some(e => e.type === 'diff:apply:result')).toBe(true);
        });
        it('应该处理工作流中的错误恢复', async () => {
            await integrationManager.init(mockContext);
            const chatManager = new chat_manager_1.ChatManager();
            await chatManager.init(mockContext);
            // 模拟 Chat 错误
            mockRemoteServiceClient.chatStream.mockRejectedValue(new Error('Network error'));
            const errorEvents = [];
            mockContext.eventBus.on('chat:error', (data) => errorEvents.push(data));
            mockContext.eventBus.emit('chat:input', {
                message: 'Test',
                sessionId: 'session-1',
            });
            await new Promise(resolve => setTimeout(resolve, 100));
            // 应该触发错误事件
            expect(errorEvents.length).toBeGreaterThan(0);
        });
        it('应该处理多个模块的并发操作', async () => {
            await integrationManager.init(mockContext);
            const fileManager = new file_manager_1.FileManager();
            const diffManager = new diff_manager_1.DiffManager();
            await fileManager.init(mockContext);
            await diffManager.init(mockContext);
            const concurrentEvents = [];
            mockContext.eventBus.on('file:opened', (data) => concurrentEvents.push({ type: 'file:opened', data }));
            mockContext.eventBus.on('diff:preview:result', (data) => concurrentEvents.push({ type: 'diff:preview:result', data }));
            // 并发执行文件操作和 Diff 预览
            mockContext.eventBus.emit('file:open', { path: '/workspace/test1.ts' });
            mockContext.eventBus.emit('file:open', { path: '/workspace/test2.ts' });
            mockLocalServiceClient.previewDiff.mockResolvedValue({
                traceId: 'trace-1',
                preview: [],
                conflicts: [],
            });
            mockContext.eventBus.emit('diff:preview', {
                changes: [
                    {
                        op: 'modify',
                        path: '/workspace/test1.ts',
                        content: 'new content',
                    },
                ],
            });
            await new Promise(resolve => setTimeout(resolve, 100));
            // 应该处理所有并发操作
            expect(concurrentEvents.length).toBeGreaterThan(0);
        });
    });
    describe('模块间通信', () => {
        it('应该正确传递事件数据', async () => {
            await integrationManager.init(mockContext);
            const chatManager = new chat_manager_1.ChatManager();
            const todoManager = new todo_manager_1.TodoManager();
            await chatManager.init(mockContext);
            await todoManager.init(mockContext);
            // Chat 触发 Todo 更新
            mockContext.eventBus.emit('communication:websocket:message', {
                type: 'todo-task-完成',
                data: {
                    session_id: 'session-1',
                    task_id: 'task-1',
                    status: 'completed',
                },
            });
            await new Promise(resolve => setTimeout(resolve, 50));
            // 验证 Todo 状态已更新
            const stateService = todoManager.getStateService();
            // 注意：这里需要先设置 Todo 列表
            stateService.setTodos('session-1', [
                {
                    id: 'task-1',
                    content: 'Task 1',
                    status: 'pending',
                    depends_on: [],
                    created_at: new Date().toISOString(),
                },
            ]);
            mockContext.eventBus.emit('communication:websocket:message', {
                type: 'todo-task-完成',
                data: {
                    session_id: 'session-1',
                    task_id: 'task-1',
                    status: 'completed',
                },
            });
            await new Promise(resolve => setTimeout(resolve, 50));
            const todos = stateService.getTodos('session-1');
            const task1 = todos.find(t => t.id === 'task-1');
            expect(task1?.status).toBe('completed');
        });
    });
});
//# sourceMappingURL=full-workflow.test.js.map