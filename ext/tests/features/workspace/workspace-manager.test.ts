/**
 * Workspace 管理器单元测试
 */

import { WorkspaceManager } from '../../../../src/features/workspace/workspace-manager';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('WorkspaceManager', () => {
  let manager: WorkspaceManager;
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
    manager = new WorkspaceManager();
  });

  describe('init', () => {
    it('应该能够初始化 Workspace 管理器', async () => {
      await manager.init(mockContext);

      const snapshotService = manager.getSnapshotService();
      expect(snapshotService).toBeDefined();

      const envService = manager.getEnvService();
      expect(envService).toBeDefined();
    });

    it('应该注册服务到依赖注入容器', async () => {
      await manager.init(mockContext);

      expect(mockContext.injector.has('workspace-snapshot-service')).toBe(true);
      expect(mockContext.injector.has('workspace-env-service')).toBe(true);
    });

    it('应该监听 Workspace 相关事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
      await manager.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith('workspace:snapshot', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('workspace:env', expect.any(Function));
    });
  });

  describe('destroy', () => {
    it('应该能够销毁 Workspace 管理器', async () => {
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

    it('应该处理快照生成事件', async () => {
      const snapshotService = manager.getSnapshotService();
      const generateSpy = jest.spyOn(snapshotService!, 'generateSnapshot').mockResolvedValue({
        id: 'snapshot-1',
        timestamp: Date.now(),
        summary: 'Snapshot summary',
      } as any);

      mockContext.eventBus.emit('workspace:snapshot', {
        save: true,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(generateSpy).toHaveBeenCalled();
    });

    it('应该处理环境信息获取事件', async () => {
      const envService = manager.getEnvService();
      const getEnvSpy = jest.spyOn(envService!, 'getEnvInfo').mockResolvedValue({
        os: 'Windows',
        nodeVersion: 'v18.0.0',
      } as any);

      mockContext.eventBus.emit('workspace:env', {});

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(getEnvSpy).toHaveBeenCalled();
    });
  });

  describe('getSnapshotService', () => {
    it('应该返回 Workspace 快照服务', async () => {
      await manager.init(mockContext);

      const snapshotService = manager.getSnapshotService();
      expect(snapshotService).toBeDefined();
    });
  });

  describe('getEnvService', () => {
    it('应该返回 Workspace 环境服务', async () => {
      await manager.init(mockContext);

      const envService = manager.getEnvService();
      expect(envService).toBeDefined();
    });
  });
});

