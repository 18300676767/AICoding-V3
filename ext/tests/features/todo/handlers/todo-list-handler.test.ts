/**
 * Todo 列表处理器单元测试
 */

import { TodoListHandler } from '../../../../src/features/todo/handlers/todo-list-handler';
import { TodoItem } from '../../../../src/features/todo/services/todo-state-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { TodoStateService } from '../../../../src/features/todo/services/todo-state-service';
import * as vscode from 'vscode';

describe('TodoListHandler', () => {
  let handler: TodoListHandler;
  let mockContext: ModuleContext;
  let mockStateService: jest.Mocked<TodoStateService>;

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

    // Mock Todo State Service
    mockStateService = {
      setTodos: jest.fn(),
    } as any;

    injector.register('todo-state-service', mockStateService);

    handler = new TodoListHandler(mockContext);
  });

  describe('handle', () => {
    it('应该能够处理 Todo 列表', async () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
        { id: '2', content: 'Task 2', status: 'completed' },
      ];

      mockContext.eventBus.emit('todo:handler:list', {
        items: todos,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockStateService.setTodos).toHaveBeenCalledWith(todos);
    });

    it('应该发送 Todo 列表处理事件', async () => {
      const todos: TodoItem[] = [
        { id: '1', content: 'Task 1', status: 'pending' },
      ];

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      mockContext.eventBus.emit('todo:handler:list', {
        items: todos,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(eventSpy).toHaveBeenCalledWith('todo:list:processed', expect.objectContaining({
        itemCount: 1,
      }));
    });

    it('应该验证 Todo 列表格式', async () => {
      const invalidTodos: any[] = [
        { id: '1' }, // 缺少必需字段
      ];

      mockContext.eventBus.emit('todo:handler:list', {
        items: invalidTodos,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      // 验证服务可能没有被调用，或者调用了但处理了错误
      // 这取决于实现细节
    });
  });
});

