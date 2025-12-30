/**
 * File 管理器单元测试
 */

import { FileManager } from '../../../../src/features/file/file-manager';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('FileManager', () => {
  let manager: FileManager;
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
    manager = new FileManager();
  });

  describe('init', () => {
    it('应该能够初始化 File 管理器', async () => {
      await manager.init(mockContext);

      const operationService = manager.getOperationService();
      expect(operationService).toBeDefined();
    });

    it('应该注册服务到依赖注入容器', async () => {
      await manager.init(mockContext);

      expect(mockContext.injector.has('file-operation-service')).toBe(true);
    });

    it('应该监听文件相关事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
      await manager.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith('file:open', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('file:save', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('file:read', expect.any(Function));
    });
  });

  describe('destroy', () => {
    it('应该能够销毁 File 管理器', async () => {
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

    it('应该处理文件打开事件', async () => {
      const openHandler = manager.getOpenHandler();
      const handleSpy = jest.spyOn(openHandler!, 'handle');

      mockContext.eventBus.emit('file:open', {
        path: '/path/to/file.ts',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(handleSpy).toHaveBeenCalled();
    });

    it('应该处理文件保存事件', async () => {
      const saveHandler = manager.getSaveHandler();
      const handleSpy = jest.spyOn(saveHandler!, 'handle');

      mockContext.eventBus.emit('file:save', {
        path: '/path/to/file.ts',
        content: 'file content',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(handleSpy).toHaveBeenCalled();
    });

    it('应该处理文件读取事件', async () => {
      const operationService = manager.getOperationService();
      const readSpy = jest.spyOn(operationService!, 'readFile').mockResolvedValue('file content');

      mockContext.eventBus.emit('file:read', {
        path: '/path/to/file.ts',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(readSpy).toHaveBeenCalledWith('/path/to/file.ts');
    });
  });

  describe('getOperationService', () => {
    it('应该返回文件操作服务', async () => {
      await manager.init(mockContext);

      const operationService = manager.getOperationService();
      expect(operationService).toBeDefined();
    });
  });

  describe('getOpenHandler', () => {
    it('应该返回文件打开处理器', async () => {
      await manager.init(mockContext);

      const openHandler = manager.getOpenHandler();
      expect(openHandler).toBeDefined();
    });
  });

  describe('getSaveHandler', () => {
    it('应该返回文件保存处理器', async () => {
      await manager.init(mockContext);

      const saveHandler = manager.getSaveHandler();
      expect(saveHandler).toBeDefined();
    });
  });
});

