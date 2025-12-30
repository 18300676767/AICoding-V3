"use strict";
/**
 * 三端 Mock 集成测试
 *
 * 测试 Extension 与 Mock Local Service 和 Remote Service 的完整交互流程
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const axios_1 = __importDefault(require("axios"));
const axios_mock_adapter_1 = __importDefault(require("axios-mock-adapter"));
const manager_1 = require("../../src/communication/manager");
const chat_manager_1 = require("../../src/features/chat/chat-manager");
const file_manager_1 = require("../../src/features/file/file-manager");
const todo_manager_1 = require("../../src/features/todo/todo-manager");
const session_manager_1 = require("../../src/features/session/session-manager");
const event_bus_1 = require("../../src/core/event-bus");
const dependency_injector_1 = require("../../src/core/dependency-injector");
const module_registry_1 = require("../../src/core/module-registry");
const ws_1 = __importDefault(require("ws"));
const vscode = __importStar(require("vscode"));
// Mock WebSocket
class MockWebSocket {
    constructor() {
        this.readyState = ws_1.default.CONNECTING;
        this.onopen = null;
        this.onmessage = null;
        this.onerror = null;
        this.onclose = null;
        this.sentMessages = [];
    }
    send(data) {
        this.sentMessages = this.sentMessages || [];
        this.sentMessages.push(JSON.parse(data));
    }
    close() {
        this.readyState = ws_1.default.CLOSED;
        if (this.onclose) {
            this.onclose({ code: 1000, reason: 'Normal closure' });
        }
    }
    simulateMessage(message) {
        if (this.onmessage) {
            this.onmessage({
                data: JSON.stringify(message),
            });
        }
    }
    simulateOpen() {
        this.readyState = ws_1.default.OPEN;
        if (this.onopen) {
            this.onopen({});
        }
    }
    simulateError(error) {
        if (this.onerror) {
            this.onerror({ error });
        }
    }
}
describe('Extension Mock Three Systems Integration', () => {
    let mockLocalAdapter;
    let mockRemoteAdapter;
    let communicationManager;
    let chatManager;
    let fileManager;
    let todoManager;
    let sessionManager;
    let mockContext;
    let mockWs;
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
                    showInformationMessage: jest.fn(),
                },
                workspace: {
                    workspaceFolders: [{
                            uri: { fsPath: '/workspace' },
                        }],
                },
            },
        };
        injector.setContext(mockContext);
        // Mock Local Service HTTP
        mockLocalAdapter = new axios_mock_adapter_1.default(axios_1.default);
        // Mock Remote Service HTTP
        mockRemoteAdapter = new axios_mock_adapter_1.default(axios_1.default);
        // Mock WebSocket
        global.WebSocket = jest.fn(() => {
            mockWs = new MockWebSocket();
            return mockWs;
        });
        // 初始化管理器
        communicationManager = new manager_1.CommunicationManager();
        chatManager = new chat_manager_1.ChatManager();
        fileManager = new file_manager_1.FileManager();
        todoManager = new todo_manager_1.TodoManager();
        sessionManager = new session_manager_1.SessionManager();
    });
    afterEach(() => {
        mockLocalAdapter.restore();
        mockRemoteAdapter.restore();
    });
    describe('聊天流程 Mock 测试', () => {
        it('应该处理聊天请求成功', async () => {
            await communicationManager.init(mockContext);
            await chatManager.init(mockContext);
            // Mock Remote Service 流式响应
            mockRemoteAdapter.onPost('/api/v1/chat/stream').reply(200, 'data: {"content": "Hello", "done": false}\n\n' +
                'data: {"content": " World", "done": false}\n\n' +
                'data: [DONE]\n\n', { 'Content-Type': 'text/event-stream' });
            const chunks = [];
            await communicationManager
                .getRemoteServiceClient()
                .chatStream('Hello', (chunk) => {
                chunks.push(chunk.content);
            });
            expect(chunks.length).toBeGreaterThan(0);
        });
        it('应该处理聊天请求失败', async () => {
            await communicationManager.init(mockContext);
            await chatManager.init(mockContext);
            mockRemoteAdapter.onPost('/api/v1/chat/stream').reply(500, {
                error: 'Internal server error',
            });
            await expect(communicationManager
                .getRemoteServiceClient()
                .chatStream('Hello', () => { })).rejects.toThrow();
        });
        it('应该处理聊天请求超时', async () => {
            await communicationManager.init(mockContext);
            await chatManager.init(mockContext);
            mockRemoteAdapter.onPost('/api/v1/chat/stream').timeout();
            await expect(communicationManager
                .getRemoteServiceClient()
                .chatStream('Hello', () => { })).rejects.toThrow();
        });
    });
    describe('文件操作流程 Mock 测试', () => {
        it('应该处理文件读取成功', async () => {
            await communicationManager.init(mockContext);
            await fileManager.init(mockContext);
            mockLocalAdapter.onPost('/tools/execute').reply(200, {
                success: true,
                data: {
                    file_path: '/path/to/file.txt',
                    content: 'file content',
                    size: 1024,
                },
            });
            const result = await communicationManager
                .getLocalServiceClient()
                .readFile('test.txt');
            expect(result).toBeDefined();
            // readFile 返回 executeTool 的结果，实际返回的是 response.data
            if (typeof result === 'string') {
                expect(result).toBe('file content');
            }
            else {
                expect(result.content || result.data?.content).toBeDefined();
            }
        });
        it('应该处理文件读取失败', async () => {
            await communicationManager.init(mockContext);
            await fileManager.init(mockContext);
            mockLocalAdapter.onPost('/tools/execute').reply(404, {
                success: false,
                error: 'File not found',
            });
            await expect(communicationManager
                .getLocalServiceClient()
                .readFile('nonexistent.txt')).rejects.toThrow();
        });
        it('应该处理文件写入成功', async () => {
            await communicationManager.init(mockContext);
            await fileManager.init(mockContext);
            mockLocalAdapter.onPost('/tools/execute').reply(200, {
                success: true,
                data: {
                    file_path: '/path/to/file.txt',
                    message: 'File written successfully',
                },
            });
            await expect(communicationManager
                .getLocalServiceClient()
                .writeFile('test.txt', 'content')).resolves.not.toThrow();
        });
    });
    describe('Todo 流程 Mock 测试', () => {
        beforeEach(async () => {
            await communicationManager.init(mockContext);
            await todoManager.init(mockContext);
            await sessionManager.init(mockContext);
            // 建立 WebSocket 连接
            setTimeout(() => {
                mockWs.simulateOpen();
            }, 10);
        });
        it('应该处理 Todo 列表接收', (done) => {
            const remoteClient = communicationManager.getRemoteServiceClient();
            remoteClient.onMessage('todo-list', (message) => {
                expect(message.type).toBe('todo-list');
                expect(message.data.todos).toBeDefined();
                expect(Array.isArray(message.data.todos)).toBe(true);
                done();
            });
            // 模拟接收 Todo 列表
            setTimeout(() => {
                mockWs.simulateMessage({
                    type: 'todo-list',
                    data: {
                        session_id: 'session-123',
                        todos: [
                            { id: 'task-1', content: 'Task 1', status: 'pending' },
                            { id: 'task-2', content: 'Task 2', status: 'pending' },
                        ],
                    },
                    timestamp: new Date().toISOString(),
                    session_id: 'session-123',
                });
            }, 50);
        });
        it('应该处理 Todo 状态更新', (done) => {
            const remoteClient = communicationManager.getRemoteServiceClient();
            remoteClient.onMessage('todo-task-完成', (message) => {
                expect(message.type).toBe('todo-task-完成');
                expect(message.data.task_id).toBe('task-1');
                expect(message.data.status).toBe('completed');
                done();
            });
            // 模拟接收 Todo 更新
            setTimeout(() => {
                mockWs.simulateMessage({
                    type: 'todo-task-完成',
                    data: {
                        session_id: 'session-123',
                        task_id: 'task-1',
                        status: 'completed',
                        completed_at: new Date().toISOString(),
                    },
                    timestamp: new Date().toISOString(),
                    session_id: 'session-123',
                });
            }, 50);
        });
        it('应该处理 Todo 执行请求', () => {
            const remoteClient = communicationManager.getRemoteServiceClient();
            const sendSpy = jest.spyOn(mockWs, 'send');
            remoteClient.sendWebSocketMessage('todo-执行', {
                task_id: 'task-1',
                context: {
                    workspace_root: '/path/to/workspace',
                },
            }, 'session-123');
            expect(sendSpy).toHaveBeenCalled();
            const sentMessage = mockWs.sentMessages[0];
            expect(sentMessage.type).toBe('todo-执行');
            expect(sentMessage.data.task_id).toBe('task-1');
        });
    });
    describe('会话管理流程 Mock 测试', () => {
        beforeEach(async () => {
            await communicationManager.init(mockContext);
            await sessionManager.init(mockContext);
            // 建立 WebSocket 连接
            setTimeout(() => {
                mockWs.simulateOpen();
            }, 10);
        });
        it('应该处理会话取消', (done) => {
            const remoteClient = communicationManager.getRemoteServiceClient();
            remoteClient.onMessage('session-取消', (message) => {
                expect(message.type).toBe('session-取消');
                expect(message.data.session_id).toBe('session-123');
                done();
            });
            // 模拟接收会话取消消息
            setTimeout(() => {
                mockWs.simulateMessage({
                    type: 'session-取消',
                    data: {
                        session_id: 'session-123',
                        reason: 'User cancelled',
                    },
                    timestamp: new Date().toISOString(),
                    session_id: 'session-123',
                });
            }, 50);
        });
    });
    describe('完整工作流 Mock 测试', () => {
        beforeEach(async () => {
            await communicationManager.init(mockContext);
            await chatManager.init(mockContext);
            await fileManager.init(mockContext);
            await todoManager.init(mockContext);
            await sessionManager.init(mockContext);
            // 建立 WebSocket 连接
            setTimeout(() => {
                mockWs.simulateOpen();
            }, 10);
        });
        it('应该处理完整的聊天和文件操作流程', async () => {
            // 1. Mock 聊天请求
            mockRemoteAdapter.onPost('/api/v1/chat/stream').reply(200, 'data: {"content": "I will read the file", "done": false}\n\n' +
                'data: [DONE]\n\n', { 'Content-Type': 'text/event-stream' });
            // 2. Mock 文件读取
            mockLocalAdapter.onPost('/tools/execute').reply(200, {
                success: true,
                data: {
                    file_path: '/path/to/file.txt',
                    content: 'file content',
                    size: 1024,
                },
            });
            // 3. 执行聊天
            const chatChunks = [];
            await communicationManager
                .getRemoteServiceClient()
                .chatStream('Read file test.txt', (chunk) => {
                chatChunks.push(chunk.content);
            });
            expect(chatChunks.length).toBeGreaterThan(0);
            // 4. 执行文件读取
            const fileResult = await communicationManager
                .getLocalServiceClient()
                .readFile('test.txt');
            expect(fileResult.data.content).toBe('file content');
        });
        it('应该处理完整的 Todo 更新流程', (done) => {
            const remoteClient = communicationManager.getRemoteServiceClient();
            let todoListReceived = false;
            let todoUpdateReceived = false;
            // 监听 Todo 列表
            remoteClient.onMessage('todo-list', (message) => {
                todoListReceived = true;
                expect(message.data.todos.length).toBeGreaterThan(0);
                // 检查是否所有消息都收到
                if (todoListReceived && todoUpdateReceived) {
                    done();
                }
            });
            // 监听 Todo 更新
            remoteClient.onMessage('todo-task-完成', (message) => {
                todoUpdateReceived = true;
                expect(message.data.task_id).toBe('task-1');
                // 检查是否所有消息都收到
                if (todoListReceived && todoUpdateReceived) {
                    done();
                }
            });
            // 模拟接收 Todo 列表
            setTimeout(() => {
                mockWs.simulateMessage({
                    type: 'todo-list',
                    data: {
                        session_id: 'session-123',
                        todos: [
                            { id: 'task-1', content: 'Task 1', status: 'pending' },
                        ],
                    },
                    timestamp: new Date().toISOString(),
                    session_id: 'session-123',
                });
                // 模拟接收 Todo 更新
                setTimeout(() => {
                    mockWs.simulateMessage({
                        type: 'todo-task-完成',
                        data: {
                            session_id: 'session-123',
                            task_id: 'task-1',
                            status: 'completed',
                        },
                        timestamp: new Date().toISOString(),
                        session_id: 'session-123',
                    });
                }, 50);
            }, 50);
        });
    });
});
//# sourceMappingURL=mock-three-systems.test.js.map