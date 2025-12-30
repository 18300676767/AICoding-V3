/**
 * Todo 状态服务单元测试
 */

import { TodoStateService, TodoItem } from '../../../../src/features/todo/services/todo-state-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('TodoStateService', () => {
  let service: TodoStateService;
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
    service = new TodoStateService(mockContext);
  });

  describe('setTodos', () => {
    it('应该能够设置 Todo 列表', () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
        { id: '2', content: 'Task 2', status: 'completed' },
      ];

      service.setTodos(todos);

      const allTodos = service.getAllTodos();
      expect(allTodos).toHaveLength(2);
    });

    it('应该发送 Todo 列表更新事件', () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
      ];

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
      service.setTodos(todos);

      expect(eventSpy).toHaveBeenCalledWith('todo:list:updated', expect.objectContaining({
        todos,
      }));
    });
  });

  describe('getAllTodos', () => {
    it('应该返回所有 Todo', () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
        { id: '2', content: 'Task 2', status: 'completed' },
      ];

      service.setTodos(todos);

      const allTodos = service.getAllTodos();
      expect(allTodos).toHaveLength(2);
    });

    it('应该在没有任何 Todo 时返回空数组', () => {
      const allTodos = service.getAllTodos();
      expect(allTodos).toEqual([]);
    });
  });

  describe('getTodo', () => {
    it('应该能够获取 Todo', () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
      ];

      service.setTodos(todos);

      const todo = service.getTodo('1');
      expect(todo).toBeDefined();
      expect(todo?.content).toBe('Task 1');
    });

    it('应该在 Todo 不存在时返回 undefined', () => {
      const todo = service.getTodo('non-existent-id');
      expect(todo).toBeUndefined();
    });
  });

  describe('updateTodo', () => {
    it('应该能够更新 Todo', () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
      ];

      service.setTodos(todos);
      service.updateTodo('1', { status: 'completed' });

      const todo = service.getTodo('1');
      expect(todo?.status).toBe('completed');
    });

    it('应该发送 Todo 更新事件', () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
      ];

      service.setTodos(todos);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      service.updateTodo('1', { status: 'completed' });

      expect(eventSpy).toHaveBeenCalledWith('todo:updated', expect.objectContaining({
        id: '1',
      }));
    });

    it('应该在 Todo 不存在时抛出错误', () => {
      expect(() => {
        service.updateTodo('non-existent-id', { status: 'completed' });
      }).toThrow('Todo not found');
    });
  });

  describe('getTodosByStatus', () => {
    it('应该根据状态获取 Todo', () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
        { id: '2', content: 'Task 2', status: 'completed' },
        { id: '3', content: 'Task 3', status: 'pending' },
      ];

      service.setTodos(todos);

      const pendingTodos = service.getTodosByStatus('pending');
      expect(pendingTodos).toHaveLength(2);

      const completedTodos = service.getTodosByStatus('completed');
      expect(completedTodos).toHaveLength(1);
    });
  });

  describe('clearTodos', () => {
    it('应该能够清除所有 Todo', () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
      ];

      service.setTodos(todos);
      service.clearTodos();

      const allTodos = service.getAllTodos();
      expect(allTodos).toHaveLength(0);
    });

    it('应该发送 Todo 列表清除事件', () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
      ];

      service.setTodos(todos);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      service.clearTodos();

      expect(eventSpy).toHaveBeenCalledWith('todo:list:cleared');
    });
  });
});

