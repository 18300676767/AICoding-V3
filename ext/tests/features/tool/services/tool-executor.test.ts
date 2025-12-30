/**
 * 工具执行器单元测试
 */

import { ToolExecutor, ToolExecutionResult } from '../../../../src/features/tool/services/tool-executor';
import { ToolDefinition, ToolCategory, ToolArchitecture } from '../../../../src/features/tool/services/tool-registry';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { LocalServiceClient } from '../../../../src/communication/local-service/client';
import { RemoteServiceClient } from '../../../../src/communication/remote-service/client';
import * as vscode from 'vscode';

describe('ToolExecutor', () => {
  let executor: ToolExecutor;
  let mockContext: ModuleContext;
  let mockLocalServiceClient: jest.Mocked<LocalServiceClient>;
  let mockRemoteServiceClient: jest.Mocked<RemoteServiceClient>;
  let mockToolRegistry: any;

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

    // Mock Local Service Client
    mockLocalServiceClient = {
      executeTool: jest.fn(),
    } as any;

    // Mock Remote Service Client
    mockRemoteServiceClient = {
      executeTool: jest.fn(),
    } as any;

    // Mock Tool Registry
    mockToolRegistry = {
      get: jest.fn(),
    };

    injector.register('local-service-client', mockLocalServiceClient);
    injector.register('remote-service-client', mockRemoteServiceClient);
    injector.register('tool-registry', mockToolRegistry);

    executor = new ToolExecutor(mockContext);
  });

  describe('execute', () => {
    it('应该能够执行本地工具', async () => {
      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
        handler: jest.fn().mockResolvedValue({ result: 'success' }),
      };

      mockToolRegistry.get.mockReturnValue(tool);

      const result = await executor.execute('test-tool', { param: 'value' });

      expect(result.success).toBe(true);
      expect(result.data).toEqual({ result: 'success' });
      expect(tool.handler).toHaveBeenCalledWith({ param: 'value' });
    });

    it('应该能够执行远程工具', async () => {
      const tool: ToolDefinition = {
        name: 'remote-tool',
        description: 'Remote tool',
        category: ToolCategory.CODE,
        architecture: ToolArchitecture.REMOTE,
        parameters: {},
      };

      mockToolRegistry.get.mockReturnValue(tool);
      mockRemoteServiceClient.executeTool.mockResolvedValue({ result: 'remote-success' });

      const result = await executor.execute('remote-tool', { param: 'value' });

      expect(result.success).toBe(true);
      expect(mockRemoteServiceClient.executeTool).toHaveBeenCalledWith('remote-tool', { param: 'value' });
    });

    it('应该能够执行混合工具（本地优先）', async () => {
      const tool: ToolDefinition = {
        name: 'hybrid-tool',
        description: 'Hybrid tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.HYBRID,
        parameters: {},
        handler: jest.fn().mockResolvedValue({ result: 'local-success' }),
      };

      mockToolRegistry.get.mockReturnValue(tool);

      const result = await executor.execute('hybrid-tool', { param: 'value' });

      expect(result.success).toBe(true);
      expect(result.data).toEqual({ result: 'local-success' });
      expect(tool.handler).toHaveBeenCalled();
    });

    it('应该在工具不存在时返回失败', async () => {
      mockToolRegistry.get.mockReturnValue(undefined);

      const result = await executor.execute('non-existent-tool', {});

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('应该验证必需参数', async () => {
      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {
          required: ['param1'],
        },
        handler: jest.fn(),
      };

      mockToolRegistry.get.mockReturnValue(tool);

      const result = await executor.execute('test-tool', {});

      expect(result.success).toBe(false);
      expect(result.error).toContain('Required parameter');
    });

    it('应该在执行失败时返回错误', async () => {
      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
        handler: jest.fn().mockRejectedValue(new Error('Execution failed')),
      };

      mockToolRegistry.get.mockReturnValue(tool);

      const result = await executor.execute('test-tool', {});

      expect(result.success).toBe(false);
      expect(result.error).toBe('Execution failed');
    });

    it('应该记录执行时间', async () => {
      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
        handler: jest.fn().mockImplementation(() => 
          new Promise(resolve => setTimeout(() => resolve({ result: 'success' }), 10))
        ),
      };

      mockToolRegistry.get.mockReturnValue(tool);

      const result = await executor.execute('test-tool', {});

      expect(result.duration).toBeGreaterThan(0);
    });

    it('应该发送执行成功事件', async () => {
      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
        handler: jest.fn().mockResolvedValue({ result: 'success' }),
      };

      mockToolRegistry.get.mockReturnValue(tool);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await executor.execute('test-tool', {});

      expect(eventSpy).toHaveBeenCalledWith('tool:executed', expect.objectContaining({
        toolName: 'test-tool',
      }));
    });

    it('应该发送执行失败事件', async () => {
      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
        handler: jest.fn().mockRejectedValue(new Error('Failed')),
      };

      mockToolRegistry.get.mockReturnValue(tool);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await executor.execute('test-tool', {});

      expect(eventSpy).toHaveBeenCalledWith('tool:execution:error', expect.objectContaining({
        toolName: 'test-tool',
      }));
    });

    it('应该在 Local Service 不可用时使用本地处理函数', async () => {
      const newInjector = new DependencyInjector();
      newInjector.setContext(mockContext);
      // 不注册 Local Service Client

      const newContext = {
        ...mockContext,
        injector: newInjector,
      };

      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
        handler: jest.fn().mockResolvedValue({ result: 'local-handler' }),
      };

      mockToolRegistry.get.mockReturnValue(tool);
      newInjector.register('tool-registry', mockToolRegistry);

      const newExecutor = new ToolExecutor(newContext);
      const result = await newExecutor.execute('test-tool', {});

      expect(result.success).toBe(true);
      expect(tool.handler).toHaveBeenCalled();
    });

    it('应该在混合工具本地失败时回退到远程', async () => {
      const tool: ToolDefinition = {
        name: 'hybrid-tool',
        description: 'Hybrid tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.HYBRID,
        parameters: {},
        handler: jest.fn().mockRejectedValue(new Error('Local failed')),
      };

      mockToolRegistry.get.mockReturnValue(tool);
      mockRemoteServiceClient.executeTool.mockResolvedValue({ result: 'remote-success' });

      const result = await executor.execute('hybrid-tool', {});

      expect(result.success).toBe(true);
      expect(mockRemoteServiceClient.executeTool).toHaveBeenCalled();
    });
  });
});

