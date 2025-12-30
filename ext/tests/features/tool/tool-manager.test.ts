/**
 * Tool 管理器单元测试
 */

import { ToolManager } from '../../../../src/features/tool/tool-manager';
import { ToolDefinition, ToolCategory, ToolArchitecture } from '../../../../src/features/tool/services/tool-registry';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('ToolManager', () => {
  let manager: ToolManager;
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
    manager = new ToolManager();
  });

  describe('init', () => {
    it('应该能够初始化 Tool 管理器', async () => {
      await manager.init(mockContext);

      const registry = manager.getRegistry();
      expect(registry).toBeDefined();

      const executor = manager.getExecutor();
      expect(executor).toBeDefined();
    });

    it('应该注册服务到依赖注入容器', async () => {
      await manager.init(mockContext);

      expect(mockContext.injector.has('tool-registry')).toBe(true);
      expect(mockContext.injector.has('tool-executor')).toBe(true);
    });

    it('应该监听工具相关事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
      await manager.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith('tool:register', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('tool:execute', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('tool:search', expect.any(Function));
    });
  });

  describe('destroy', () => {
    it('应该能够销毁 Tool 管理器', async () => {
      await manager.init(mockContext);
      await manager.destroy();

      // 验证没有抛出错误
      expect(() => manager.destroy()).not.toThrow();
    });

    it('应该清理工具注册表', async () => {
      await manager.init(mockContext);

      const registry = manager.getRegistry();
      const clearSpy = jest.spyOn(registry!, 'clear');

      await manager.destroy();

      expect(clearSpy).toHaveBeenCalled();
    });
  });

  describe('事件处理', () => {
    beforeEach(async () => {
      await manager.init(mockContext);
    });

    it('应该处理工具注册事件', () => {
      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      };

      const registry = manager.getRegistry();
      const registerSpy = jest.spyOn(registry!, 'register');

      mockContext.eventBus.emit('tool:register', { tool });

      expect(registerSpy).toHaveBeenCalledWith(tool);
    });

    it('应该处理工具执行事件', async () => {
      const executor = manager.getExecutor();
      const executeSpy = jest.spyOn(executor!, 'execute').mockResolvedValue({
        success: true,
        data: { result: 'success' },
        duration: 10,
        toolName: 'test-tool',
      });

      mockContext.eventBus.emit('tool:execute', {
        toolName: 'test-tool',
        params: { param: 'value' },
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(executeSpy).toHaveBeenCalledWith('test-tool', { param: 'value' });
    });

    it('应该在工具执行失败时显示错误', async () => {
      const executor = manager.getExecutor();
      jest.spyOn(executor!, 'execute').mockResolvedValue({
        success: false,
        error: 'Execution failed',
        duration: 10,
        toolName: 'test-tool',
      });

      const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');

      mockContext.eventBus.emit('tool:execute', {
        toolName: 'test-tool',
        params: {},
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(showErrorSpy).toHaveBeenCalled();
    });

    it('应该处理工具搜索事件', () => {
      const registry = manager.getRegistry();
      const searchSpy = jest.spyOn(registry!, 'search').mockReturnValue([]);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      mockContext.eventBus.emit('tool:search', { query: 'test' });

      expect(searchSpy).toHaveBeenCalledWith('test');
      expect(eventSpy).toHaveBeenCalledWith('tool:search:results', expect.objectContaining({
        query: 'test',
      }));
    });
  });

  describe('getRegistry', () => {
    it('应该返回工具注册表', async () => {
      await manager.init(mockContext);

      const registry = manager.getRegistry();
      expect(registry).toBeDefined();
    });
  });

  describe('getExecutor', () => {
    it('应该返回工具执行器', async () => {
      await manager.init(mockContext);

      const executor = manager.getExecutor();
      expect(executor).toBeDefined();
    });
  });
});

