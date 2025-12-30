/**
 * Todo 更新流程集成测试
 * 
 * 测试从接收 Todo 列表到更新完成的完整流程
 */

import { TodoManager } from '../../src/features/todo/todo-manager';
import { TodoStateService, TodoItem, TodoStatus } from '../../src/features/todo/services/todo-state-service';
import { TodoListHandler } from '../../src/features/todo/handlers/todo-list-handler';
import { TodoUpdateHandler } from '../../src/features/todo/handlers/todo-update-handler';
import { ModuleContext } from '../../src/core/types';
import { EventBus } from '../../src/core/event-bus';
import { DependencyInjector } from '../../src/core/dependency-injector';
import { ModuleRegistry } from '../../src/core/module-registry';
import * as vscode from 'vscode';

describe('Todo Update Flow Integration', () => {
  let mockContext: ModuleContext;
  let todoManager: TodoManager;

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

    // 初始化 Todo 管理器
    todoManager = new TodoManager();
  });

  describe('完整 Todo 更新流程', () => {
    it('应该完成从接收列表到更新完成的完整流程', async () => {
      await todoManager.init(mockContext);

      const sessionId = 'session-1';
      const todos: TodoItem[] = [
        {
          id: 'task-1',
          content: 'Task 1',
          status: TodoStatus.PENDING,
          depends_on: [],
          created_at: new Date().toISOString(),
        },
        {
          id: 'task-2',
          content: 'Task 2',
          status: TodoStatus.PENDING,
          depends_on: ['task-1'],
          created_at: new Date().toISOString(),
        },
      ];

      // 步骤 1: 接收 Todo 列表
      const listEvents: any[] = [];
      mockContext.eventBus.on('todo:state:updated', (data) => listEvents.push(data));

      mockContext.eventBus.emit('todo:list', {
        sessionId,
        items: todos,
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(listEvents.length).toBeGreaterThan(0);

      // 验证 Todo 列表已设置
      const stateService = todoManager.getStateService();
      const storedTodos = stateService.getTodos(sessionId);
      expect(storedTodos).toHaveLength(2);

      // 步骤 2: 更新 Todo 状态
      const updateEvents: any[] = [];
      mockContext.eventBus.on('todo:state:updated', (data) => {
        if (data.updatedTodo) {
          updateEvents.push(data);
        }
      });

      mockContext.eventBus.emit('todo:update', {
        sessionId,
        taskId: 'task-1',
        status: TodoStatus.COMPLETED,
        result: {
          success: true,
          message: 'Task completed',
        },
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(updateEvents.length).toBeGreaterThan(0);

      // 验证 Todo 状态已更新
      const updatedTodos = stateService.getTodos(sessionId);
      const task1 = updatedTodos.find(t => t.id === 'task-1');
      expect(task1?.status).toBe(TodoStatus.COMPLETED);
      expect(task1?.completed_at).toBeDefined();
    });

    it('应该处理 Todo 失败场景', async () => {
      await todoManager.init(mockContext);

      const sessionId = 'session-1';
      const todos: TodoItem[] = [
        {
          id: 'task-1',
          content: 'Task 1',
          status: TodoStatus.PENDING,
          depends_on: [],
          created_at: new Date().toISOString(),
        },
      ];

      // 设置初始列表
      mockContext.eventBus.emit('todo:list', {
        sessionId,
        items: todos,
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      // 更新为失败状态
      mockContext.eventBus.emit('todo:update', {
        sessionId,
        taskId: 'task-1',
        status: TodoStatus.FAILED,
        error: {
          code: 'ERROR_CODE',
          message: 'Task failed',
        },
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      const stateService = todoManager.getStateService();
      const updatedTodos = stateService.getTodos(sessionId);
      const task1 = updatedTodos.find(t => t.id === 'task-1');
      expect(task1?.status).toBe(TodoStatus.FAILED);
      expect(task1?.failed_at).toBeDefined();
      expect(task1?.error).toBeDefined();
    });

    it('应该处理所有 Todo 完成场景', async () => {
      await todoManager.init(mockContext);

      const sessionId = 'session-1';
      const todos: TodoItem[] = [
        {
          id: 'task-1',
          content: 'Task 1',
          status: TodoStatus.PENDING,
          depends_on: [],
          created_at: new Date().toISOString(),
        },
        {
          id: 'task-2',
          content: 'Task 2',
          status: TodoStatus.PENDING,
          depends_on: [],
          created_at: new Date().toISOString(),
        },
      ];

      // 设置初始列表
      mockContext.eventBus.emit('todo:list', {
        sessionId,
        items: todos,
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      // 完成第一个任务
      mockContext.eventBus.emit('todo:update', {
        sessionId,
        taskId: 'task-1',
        status: TodoStatus.COMPLETED,
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      // 完成第二个任务
      const allCompletedEvents: any[] = [];
      mockContext.eventBus.on('todo:all:completed', (data) => allCompletedEvents.push(data));

      mockContext.eventBus.emit('todo:update', {
        sessionId,
        taskId: 'task-2',
        status: TodoStatus.COMPLETED,
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      // 应该触发所有完成事件
      expect(allCompletedEvents.length).toBeGreaterThan(0);

      const stateService = todoManager.getStateService();
      expect(stateService.areAllTodosCompleted(sessionId)).toBe(true);
    });
  });

  describe('Todo 依赖处理', () => {
    it('应该正确处理 Todo 依赖关系', async () => {
      await todoManager.init(mockContext);

      const sessionId = 'session-1';
      const todos: TodoItem[] = [
        {
          id: 'task-1',
          content: 'Task 1',
          status: TodoStatus.PENDING,
          depends_on: [],
          created_at: new Date().toISOString(),
        },
        {
          id: 'task-2',
          content: 'Task 2',
          status: TodoStatus.PENDING,
          depends_on: ['task-1'],
          created_at: new Date().toISOString(),
        },
      ];

      mockContext.eventBus.emit('todo:list', {
        sessionId,
        items: todos,
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      const stateService = todoManager.getStateService();
      const storedTodos = stateService.getTodos(sessionId);

      expect(storedTodos[0].depends_on).toEqual([]);
      expect(storedTodos[1].depends_on).toContain('task-1');
    });
  });

  describe('Todo 状态查询', () => {
    it('应该能够查询待处理的 Todo', async () => {
      await todoManager.init(mockContext);

      const sessionId = 'session-1';
      const todos: TodoItem[] = [
        {
          id: 'task-1',
          content: 'Task 1',
          status: TodoStatus.PENDING,
          depends_on: [],
          created_at: new Date().toISOString(),
        },
        {
          id: 'task-2',
          content: 'Task 2',
          status: TodoStatus.IN_PROGRESS,
          depends_on: [],
          created_at: new Date().toISOString(),
        },
        {
          id: 'task-3',
          content: 'Task 3',
          status: TodoStatus.COMPLETED,
          depends_on: [],
          created_at: new Date().toISOString(),
        },
      ];

      mockContext.eventBus.emit('todo:list', {
        sessionId,
        items: todos,
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      const stateService = todoManager.getStateService();
      const pendingTodos = stateService.getPendingTodos(sessionId);

      expect(pendingTodos.length).toBe(2);
      expect(pendingTodos.every(t => 
        t.status === TodoStatus.PENDING || t.status === TodoStatus.IN_PROGRESS
      )).toBe(true);
    });
  });

  describe('Todo 事件流', () => {
    it('应该正确触发 Todo 事件序列', async () => {
      await todoManager.init(mockContext);

      const events: any[] = [];
      mockContext.eventBus.on('todo:state:updated', (data) => events.push({ type: 'state:updated', data }));
      mockContext.eventBus.on('todo:all:completed', (data) => events.push({ type: 'all:completed', data }));

      const sessionId = 'session-1';
      const todos: TodoItem[] = [
        {
          id: 'task-1',
          content: 'Task 1',
          status: TodoStatus.PENDING,
          depends_on: [],
          created_at: new Date().toISOString(),
        },
      ];

      // 接收列表
      mockContext.eventBus.emit('todo:list', { sessionId, items: todos });
      await new Promise(resolve => setTimeout(resolve, 50));

      // 更新状态
      mockContext.eventBus.emit('todo:update', {
        sessionId,
        taskId: 'task-1',
        status: TodoStatus.COMPLETED,
      });
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(events.length).toBeGreaterThan(0);
    });
  });
});

