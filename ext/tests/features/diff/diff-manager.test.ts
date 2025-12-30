/**
 * Diff 管理器单元测试
 */

import { DiffManager } from '../../../../src/features/diff/diff-manager';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('DiffManager', () => {
  let manager: DiffManager;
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
    manager = new DiffManager();
  });

  describe('init', () => {
    it('应该能够初始化 Diff 管理器', async () => {
      await manager.init(mockContext);

      const previewService = manager.getPreviewService();
      expect(previewService).toBeDefined();

      const applyService = manager.getApplyService();
      expect(applyService).toBeDefined();
    });

    it('应该注册服务到依赖注入容器', async () => {
      await manager.init(mockContext);

      expect(mockContext.injector.has('diff-preview-service')).toBe(true);
      expect(mockContext.injector.has('diff-apply-service')).toBe(true);
    });

    it('应该监听 Diff 相关事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
      await manager.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith('diff:preview', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('diff:apply', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('diff:rollback', expect.any(Function));
    });
  });

  describe('destroy', () => {
    it('应该能够销毁 Diff 管理器', async () => {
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

    it('应该处理 Diff 预览事件', async () => {
      const previewHandler = manager.getPreviewHandler();
      const handleSpy = jest.spyOn(previewHandler!, 'handle');

      mockContext.eventBus.emit('diff:preview', {
        filePath: '/path/to/file.ts',
        diff: 'diff content',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(handleSpy).toHaveBeenCalled();
    });

    it('应该处理 Diff 应用事件', async () => {
      const applyHandler = manager.getApplyHandler();
      const handleSpy = jest.spyOn(applyHandler!, 'handle');

      mockContext.eventBus.emit('diff:apply', {
        filePath: '/path/to/file.ts',
        diff: 'diff content',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(handleSpy).toHaveBeenCalled();
    });

    it('应该处理 Diff 回滚事件', async () => {
      const rollbackHandler = manager.getRollbackHandler();
      const handleSpy = jest.spyOn(rollbackHandler!, 'handle');

      mockContext.eventBus.emit('diff:rollback', {
        snapshotId: 'snapshot-1',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(handleSpy).toHaveBeenCalled();
    });
  });

  describe('getPreviewService', () => {
    it('应该返回 Diff 预览服务', async () => {
      await manager.init(mockContext);

      const previewService = manager.getPreviewService();
      expect(previewService).toBeDefined();
    });
  });

  describe('getApplyService', () => {
    it('应该返回 Diff 应用服务', async () => {
      await manager.init(mockContext);

      const applyService = manager.getApplyService();
      expect(applyService).toBeDefined();
    });
  });
});

