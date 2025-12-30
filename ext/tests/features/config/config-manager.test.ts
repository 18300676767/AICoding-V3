/**
 * Config 管理器单元测试
 */

import { ConfigManager } from '../../../../src/features/config/config-manager';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('ConfigManager', () => {
  let manager: ConfigManager;
  let mockContext: ModuleContext;
  let mockWorkspaceConfig: any;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

    // Mock workspace configuration
    mockWorkspaceConfig = {
      get: jest.fn(),
      update: jest.fn(),
    };

    const mockWorkspace = {
      getConfiguration: jest.fn().mockReturnValue(mockWorkspaceConfig),
      onDidChangeConfiguration: jest.fn(),
    } as any;

    mockContext = {
      eventBus,
      injector,
      registry,
      vscode: {
        ...vscode,
        workspace: mockWorkspace,
        window: {
          showErrorMessage: jest.fn(),
        } as any,
      } as any,
    };

    injector.setContext(mockContext);
    manager = new ConfigManager();
  });

  describe('init', () => {
    it('应该能够初始化 Config 管理器', async () => {
      await manager.init(mockContext);

      const configService = manager.getConfigService();
      expect(configService).toBeDefined();
    });

    it('应该注册服务到依赖注入容器', async () => {
      await manager.init(mockContext);

      expect(mockContext.injector.has('config-service')).toBe(true);
    });

    it('应该监听配置相关事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
      await manager.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith('config:get', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('config:set', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('config:validate', expect.any(Function));
    });
  });

  describe('destroy', () => {
    it('应该能够销毁 Config 管理器', async () => {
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

    it('应该处理配置获取事件', async () => {
      mockWorkspaceConfig.get.mockReturnValue('http://localhost:3001');
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      mockContext.eventBus.emit('config:get', {
        key: 'localService.url',
        defaultValue: 'http://localhost:3001',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(eventSpy).toHaveBeenCalledWith('config:value', expect.objectContaining({
        key: 'localService.url',
      }));
    });

    it('应该处理配置设置事件', async () => {
      mockWorkspaceConfig.update.mockResolvedValue(undefined);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      mockContext.eventBus.emit('config:set', {
        key: 'localService.url',
        value: 'http://localhost:3002',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(eventSpy).toHaveBeenCalledWith('config:set:success', expect.objectContaining({
        key: 'localService.url',
      }));
    });

    it('应该在配置设置失败时显示错误', async () => {
      mockWorkspaceConfig.update.mockRejectedValue(new Error('Update failed'));
      const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');

      mockContext.eventBus.emit('config:set', {
        key: 'localService.url',
        value: 'http://localhost:3002',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(showErrorSpy).toHaveBeenCalled();
    });

    it('应该处理配置验证事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      mockContext.eventBus.emit('config:validate', {
        config: { 'aicoding.localService.url': 'http://localhost:3001' },
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(eventSpy).toHaveBeenCalledWith('config:validation:result', expect.objectContaining({
        validation: expect.any(Object),
      }));
    });
  });

  describe('getConfigService', () => {
    it('应该返回配置服务', async () => {
      await manager.init(mockContext);

      const configService = manager.getConfigService();
      expect(configService).toBeDefined();
    });
  });
});

