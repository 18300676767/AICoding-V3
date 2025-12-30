/**
 * Todo 更新处理器单元测试
 */

import { TodoUpdateHandler } from '../../../../src/features/todo/handlers/todo-update-handler';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { TodoStateService } from '../../../../src/features/todo/services/todo-state-service';
import * as vscode from 'vscode';

describe('TodoUpdateHandler', () => {
  let handler: TodoUpdateHandler;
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
      updateTodo: jest.fn(),
      getTodo: jest.fn().mockReturnValue({
        id: '1',
        content: 'Task 1',
        status: 'pending',
      }),
    } as any;

    injector.register('todo-state-service', mockStateService);

    handler = new TodoUpdateHandler(mockContext);
  });

  describe('handle', () => {
    it('应该能够处理 Todo 更新', async () => {
      mockContext.eventBus.emit('todo:handler:update', {
        id: '1',
        status: 'completed',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockStateService.updateTodo).toHaveBeenCalledWith('1', {
        status: 'completed',
      });
    });

    it('应该发送 Todo 更新处理事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      mockContext.eventBus.emit('todo:handler:update', {
        id: '1',
        status: 'completed',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(eventSpy).toHaveBeenCalledWith('todo:update:processed', expect.objectContaining({
        id: '1',
      }));
    });

    it('应该在 Todo 不存在时发送错误事件', async () => {
      mockStateService.getTodo.mockReturnValue(undefined);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      mockContext.eventBus.emit('todo:handler:update', {
        id: 'non-existent-id',
        status: 'completed',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(eventSpy).toHaveBeenCalledWith('todo:update:error', expect.objectContaining({
        id: 'non-existent-id',
      }));
    });
  });
});

