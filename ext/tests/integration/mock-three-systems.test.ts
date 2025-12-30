/**
 * 三端 Mock 集成测试
 * 
 * 测试 Extension 与 Mock Local Service 和 Remote Service 的完整交互流程
 */

import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { CommunicationManager } from '../../src/communication/manager';
import { ChatManager } from '../../src/features/chat/chat-manager';
import { FileManager } from '../../src/features/file/file-manager';
import { TodoManager } from '../../src/features/todo/todo-manager';
import { SessionManager } from '../../src/features/session/session-manager';
import { ModuleContext } from '../../src/core/types';
import { EventBus } from '../../src/core/event-bus';
import { DependencyInjector } from '../../src/core/dependency-injector';
import { ModuleRegistry } from '../../src/core/module-registry';
import { RemoteServiceClient } from '../../src/communication/remote-service/client';
import WebSocket from 'ws';
import * as vscode from 'vscode';

// Mock WebSocket
class MockWebSocket {
  readyState: number = WebSocket.CONNECTING;
  onopen: ((event: any) => void) | null = null;
  onmessage: ((event: any) => void) | null = null;
  onerror: ((event: any) => void) | null = null;
  onclose: ((event: any) => void) | null = null;

  send(data: string) {
    this.sentMessages = this.sentMessages || [];
    this.sentMessages.push(JSON.parse(data));
  }

  close() {
    this.readyState = WebSocket.CLOSED;
    if (this.onclose) {
      this.onclose({ code: 1000, reason: 'Normal closure' });
    }
  }

  simulateMessage(message: any) {
    if (this.onmessage) {
      this.onmessage({
        data: JSON.stringify(message),
      } as any);
    }
  }

  simulateOpen() {
    this.readyState = WebSocket.OPEN;
    if (this.onopen) {
      this.onopen({});
    }
  }

  simulateError(error: Error) {
    if (this.onerror) {
      this.onerror({ error } as any);
    }
  }

  sentMessages: any[] = [];
}

describe('Extension Mock Three Systems Integration', () => {
  let mockLocalAdapter: MockAdapter;
  let mockRemoteAdapter: MockAdapter;
  let communicationManager: CommunicationManager;
  let chatManager: ChatManager;
  let fileManager: FileManager;
  let todoManager: TodoManager;
  let sessionManager: SessionManager;
  let mockContext: ModuleContext;
  let mockWs: MockWebSocket;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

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
        } as any,
        workspace: {
          workspaceFolders: [{
            uri: { fsPath: '/workspace' },
          }] as any,
        } as any,
      } as any,
    };

    injector.setContext(mockContext);

    // Mock Local Service HTTP
    mockLocalAdapter = new MockAdapter(axios);
    
    // Mock Remote Service HTTP
    mockRemoteAdapter = new MockAdapter(axios);

    // Mock WebSocket
    (global as any).WebSocket = jest.fn(() => {
      mockWs = new MockWebSocket();
      return mockWs;
    });

    // 初始化管理器
    communicationManager = new CommunicationManager();
    chatManager = new ChatManager();
    fileManager = new FileManager();
    todoManager = new TodoManager();
    sessionManager = new SessionManager();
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
      mockRemoteAdapter.onPost('/api/v1/chat/stream').reply(200, 
        'data: {"content": "Hello", "done": false}\n\n' +
        'data: {"content": " World", "done": false}\n\n' +
        'data: [DONE]\n\n',
        { 'Content-Type': 'text/event-stream' }
      );

      const chunks: string[] = [];
      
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

      await expect(
        communicationManager
          .getRemoteServiceClient()
          .chatStream('Hello', () => {})
      ).rejects.toThrow();
    });

    it('应该处理聊天请求超时', async () => {
      await communicationManager.init(mockContext);
      await chatManager.init(mockContext);

      mockRemoteAdapter.onPost('/api/v1/chat/stream').timeout();

      await expect(
        communicationManager
          .getRemoteServiceClient()
          .chatStream('Hello', () => {})
      ).rejects.toThrow();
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
      } else {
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

      await expect(
        communicationManager
          .getLocalServiceClient()
          .readFile('nonexistent.txt')
      ).rejects.toThrow();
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

      await expect(
        communicationManager
          .getLocalServiceClient()
          .writeFile('test.txt', 'content')
      ).resolves.not.toThrow();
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
      mockRemoteAdapter.onPost('/api/v1/chat/stream').reply(200, 
        'data: {"content": "I will read the file", "done": false}\n\n' +
        'data: [DONE]\n\n',
        { 'Content-Type': 'text/event-stream' }
      );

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
      const chatChunks: string[] = [];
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

