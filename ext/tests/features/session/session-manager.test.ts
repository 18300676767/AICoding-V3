/**
 * Session 管理器单元测试
 */

import { SessionManager } from '../../../../src/features/session/session-manager';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('SessionManager', () => {
  let manager: SessionManager;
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
      extensionContext: {
        globalStorageUri: {
          fsPath: '/tmp/test',
        },
      } as any,
    };

    injector.setContext(mockContext);
    manager = new SessionManager();
  });

  describe('init', () => {
    it('应该能够初始化 Session 管理器', async () => {
      await manager.init(mockContext);

      const stateService = manager.getStateService();
      expect(stateService).toBeDefined();

      const persistenceService = manager.getPersistenceService();
      expect(persistenceService).toBeDefined();
    });

    it('应该注册服务到依赖注入容器', async () => {
      await manager.init(mockContext);

      expect(mockContext.injector.has('session-state-service')).toBe(true);
      expect(mockContext.injector.has('session-persistence-service')).toBe(true);
    });

    it('应该监听 Session 相关事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
      await manager.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith('session:create', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('session:activate', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('session:close', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('session:delete', expect.any(Function));
    });

    it('应该在没有活跃 Session 时创建默认 Session', async () => {
      await manager.init(mockContext);

      const stateService = manager.getStateService();
      const activeSession = stateService?.getActiveSession();

      expect(activeSession).toBeDefined();
    });
  });

  describe('destroy', () => {
    it('应该能够销毁 Session 管理器', async () => {
      await manager.init(mockContext);
      await manager.destroy();

      // 验证没有抛出错误
      expect(() => manager.destroy()).not.toThrow();
    });

    it('应该保存 Session 数据', async () => {
      await manager.init(mockContext);

      const stateService = manager.getStateService();
      stateService?.createSession('Test Session');

      const persistenceService = manager.getPersistenceService();
      const saveSpy = jest.spyOn(persistenceService!, 'saveSessions');

      await manager.destroy();

      expect(saveSpy).toHaveBeenCalled();
    });
  });

  describe('事件处理', () => {
    beforeEach(async () => {
      await manager.init(mockContext);
    });

    it('应该处理 Session 创建事件', async () => {
      const stateService = manager.getStateService();
      const createSpy = jest.spyOn(stateService!, 'createSession');

      mockContext.eventBus.emit('session:create', {
        name: 'New Session',
        workspaceRoot: '/path/to/workspace',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(createSpy).toHaveBeenCalledWith('New Session', '/path/to/workspace');
    });

    it('应该处理 Session 激活事件', async () => {
      const stateService = manager.getStateService();
      const sessionId = stateService?.createSession('Test Session') || '';

      const setActiveSpy = jest.spyOn(stateService!, 'setActiveSession');

      mockContext.eventBus.emit('session:activate', {
        sessionId,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(setActiveSpy).toHaveBeenCalledWith(sessionId);
    });

    it('应该处理 Session 关闭事件', async () => {
      const stateService = manager.getStateService();
      const sessionId = stateService?.createSession('Test Session') || '';

      const closeSpy = jest.spyOn(stateService!, 'closeSession');

      mockContext.eventBus.emit('session:close', {
        sessionId,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(closeSpy).toHaveBeenCalledWith(sessionId);
    });

    it('应该处理 Session 删除事件', async () => {
      const stateService = manager.getStateService();
      const sessionId = stateService?.createSession('Test Session') || '';

      const deleteSpy = jest.spyOn(stateService!, 'deleteSession');

      mockContext.eventBus.emit('session:delete', {
        sessionId,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(deleteSpy).toHaveBeenCalledWith(sessionId);
    });
  });

  describe('getStateService', () => {
    it('应该返回 Session 状态服务', async () => {
      await manager.init(mockContext);

      const stateService = manager.getStateService();
      expect(stateService).toBeDefined();
    });
  });

  describe('getPersistenceService', () => {
    it('应该返回 Session 持久化服务', async () => {
      await manager.init(mockContext);

      const persistenceService = manager.getPersistenceService();
      expect(persistenceService).toBeDefined();
    });
  });
});

