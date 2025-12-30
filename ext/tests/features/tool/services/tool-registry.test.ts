/**
 * 工具注册表单元测试
 */

import { ToolRegistry, ToolDefinition, ToolCategory, ToolArchitecture } from '../../../../src/features/tool/services/tool-registry';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('ToolRegistry', () => {
  let registry: ToolRegistry;
  let mockContext: ModuleContext;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry_module = new ModuleRegistry();

    mockContext = {
      eventBus,
      injector,
      registry: registry_module,
      vscode: vscode,
    };

    injector.setContext(mockContext);
    registry = new ToolRegistry(mockContext);
  });

  describe('register', () => {
    it('应该能够注册工具', () => {
      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      };

      registry.register(tool);

      const registered = registry.get('test-tool');
      expect(registered).toBeDefined();
      expect(registered?.name).toBe('test-tool');
    });

    it('应该覆盖已注册的工具', () => {
      const tool1: ToolDefinition = {
        name: 'test-tool',
        description: 'Original',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      };

      const tool2: ToolDefinition = {
        name: 'test-tool',
        description: 'Updated',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      };

      registry.register(tool1);
      registry.register(tool2);

      const registered = registry.get('test-tool');
      expect(registered?.description).toBe('Updated');
    });

    it('应该发送工具注册事件', () => {
      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      };

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
      registry.register(tool);

      expect(eventSpy).toHaveBeenCalledWith('tool:registered', expect.objectContaining({
        toolName: 'test-tool',
      }));
    });

    it('应该在工具定义无效时抛出错误', () => {
      const invalidTool: any = {
        name: 'test-tool',
        // 缺少必需字段
      };

      expect(() => {
        registry.register(invalidTool);
      }).toThrow();
    });
  });

  describe('registerMany', () => {
    it('应该能够注册多个工具', () => {
      const tools: ToolDefinition[] = [
        {
          name: 'tool-1',
          description: 'Tool 1',
          category: ToolCategory.FILE,
          architecture: ToolArchitecture.LOCAL,
          parameters: {},
        },
        {
          name: 'tool-2',
          description: 'Tool 2',
          category: ToolCategory.CODE,
          architecture: ToolArchitecture.REMOTE,
          parameters: {},
        },
      ];

      registry.registerMany(tools);

      expect(registry.get('tool-1')).toBeDefined();
      expect(registry.get('tool-2')).toBeDefined();
    });
  });

  describe('get', () => {
    it('应该能够获取工具', () => {
      const tool: ToolDefinition = {
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      };

      registry.register(tool);
      const retrieved = registry.get('test-tool');

      expect(retrieved).toBeDefined();
      expect(retrieved?.name).toBe('test-tool');
    });

    it('应该在工具不存在时返回 undefined', () => {
      const tool = registry.get('non-existent-tool');
      expect(tool).toBeUndefined();
    });
  });

  describe('getAll', () => {
    it('应该返回所有工具', () => {
      registry.register({
        name: 'tool-1',
        description: 'Tool 1',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      });

      registry.register({
        name: 'tool-2',
        description: 'Tool 2',
        category: ToolCategory.CODE,
        architecture: ToolArchitecture.REMOTE,
        parameters: {},
      });

      const allTools = registry.getAll();
      expect(allTools).toHaveLength(2);
    });
  });

  describe('getByCategory', () => {
    it('应该根据类别获取工具', () => {
      registry.register({
        name: 'file-tool',
        description: 'File tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      });

      registry.register({
        name: 'code-tool',
        description: 'Code tool',
        category: ToolCategory.CODE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      });

      const fileTools = registry.getByCategory(ToolCategory.FILE);
      expect(fileTools).toHaveLength(1);
      expect(fileTools[0].name).toBe('file-tool');
    });
  });

  describe('getByArchitecture', () => {
    it('应该根据架构类型获取工具', () => {
      registry.register({
        name: 'local-tool',
        description: 'Local tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      });

      registry.register({
        name: 'remote-tool',
        description: 'Remote tool',
        category: ToolCategory.CODE,
        architecture: ToolArchitecture.REMOTE,
        parameters: {},
      });

      const localTools = registry.getByArchitecture(ToolArchitecture.LOCAL);
      expect(localTools).toHaveLength(1);
      expect(localTools[0].name).toBe('local-tool');
    });
  });

  describe('search', () => {
    it('应该能够搜索工具', () => {
      registry.register({
        name: 'file-reader',
        description: 'Reads files',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
        tags: ['file', 'read'],
      });

      registry.register({
        name: 'file-writer',
        description: 'Writes files',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
        tags: ['file', 'write'],
      });

      const results = registry.search('read');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('file-reader');
    });

    it('应该根据标签搜索工具', () => {
      registry.register({
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
        tags: ['test', 'debug'],
      });

      const results = registry.search('debug');
      expect(results).toHaveLength(1);
    });
  });

  describe('has', () => {
    it('应该检查工具是否存在', () => {
      registry.register({
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      });

      expect(registry.has('test-tool')).toBe(true);
      expect(registry.has('non-existent-tool')).toBe(false);
    });
  });

  describe('unregister', () => {
    it('应该能够移除工具', () => {
      registry.register({
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      });

      registry.unregister('test-tool');
      expect(registry.has('test-tool')).toBe(false);
    });

    it('应该发送工具移除事件', () => {
      registry.register({
        name: 'test-tool',
        description: 'Test tool',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      });

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
      registry.unregister('test-tool');

      expect(eventSpy).toHaveBeenCalledWith('tool:unregistered', expect.objectContaining({
        toolName: 'test-tool',
      }));
    });
  });

  describe('clear', () => {
    it('应该清除所有工具', () => {
      registry.register({
        name: 'tool-1',
        description: 'Tool 1',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      });

      registry.register({
        name: 'tool-2',
        description: 'Tool 2',
        category: ToolCategory.CODE,
        architecture: ToolArchitecture.REMOTE,
        parameters: {},
      });

      registry.clear();
      expect(registry.getCount()).toBe(0);
    });
  });

  describe('getCount', () => {
    it('应该返回工具数量', () => {
      expect(registry.getCount()).toBe(0);

      registry.register({
        name: 'tool-1',
        description: 'Tool 1',
        category: ToolCategory.FILE,
        architecture: ToolArchitecture.LOCAL,
        parameters: {},
      });

      expect(registry.getCount()).toBe(1);
    });
  });
});

