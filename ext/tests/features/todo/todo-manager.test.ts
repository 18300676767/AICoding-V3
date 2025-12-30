/**
 * Todo 管理器单元测试
 */

import { TodoManager } from '../../../../src/features/todo/todo-manager';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('TodoManager', () => {
  let manager: TodoManager;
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
    manager = new TodoManager();
  });

  describe('init', () => {
    it('应该能够初始化 Todo 管理器', async () => {
      await manager.init(mockContext);

      const stateService = manager.getStateService();
      expect(stateService).toBeDefined();
    });

    it('应该注册服务到依赖注入容器', async () => {
      await manager.init(mockContext);

      expect(mockContext.injector.has('todo-state-service')).toBe(true);
    });

    it('应该监听 Todo 相关事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
      await manager.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith('todo:list', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('todo:update', expect.any(Function));
    });
  });

  describe('destroy', () => {
    it('应该能够销毁 Todo 管理器', async () => {
      await manager.init(mockContext);
      await manager.destroy();

      // 验证没有抛出错误
      expect(() => manager.destroy()).not.toThrow();
    });
  });

  describe('事件处理', () => {
    beforeEach(async () => {
      await manager.init(mockContext);
    });

    it('应该处理 Todo 列表事件', async () => {
      const listHandler = manager.getListHandler();
      const handleSpy = jest.spyOn(listHandler!, 'handle');

      mockContext.eventBus.emit('todo:list', {
        items: [
          { id: '1', content: 'Task 1', status: 'pending' },
        ],
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(handleSpy).toHaveBeenCalled();
    });

    it('应该处理 Todo 更新事件', async () => {
      const updateHandler = manager.getUpdateHandler();
      const handleSpy = jest.spyOn(updateHandler!, 'handle');

      mockContext.eventBus.emit('todo:update', {
        id: '1',
        status: 'completed',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(handleSpy).toHaveBeenCalled();
    });
  });

  describe('getStateService', () => {
    it('应该返回 Todo 状态服务', async () => {
      await manager.init(mockContext);

      const stateService = manager.getStateService();
      expect(stateService).toBeDefined();
    });
  });
});
