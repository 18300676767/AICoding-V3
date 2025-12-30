/**
 * 集成管理器单元测试
 */

import { IntegrationManager } from '../../src/core/integration-manager';
import { IModule } from '../../src/core/types';
import * as vscode from 'vscode';

describe('IntegrationManager', () => {
  let manager: IntegrationManager;
  let mockContext: vscode.ExtensionContext;

  beforeEach(() => {
    mockContext = {
      subscriptions: [],
    } as any;

    manager = new IntegrationManager(mockContext);
  });

  afterEach(async () => {
    await manager.destroyAll();
  });

  describe('register', () => {
    it('应该能够注册模块', () => {
      const module: IModule = {
        name: 'test-module',
      };

      manager.register(module);

      const registry = manager.getRegistry();
      expect(registry.has('test-module')).toBe(true);
      expect(registry.get('test-module')).toBe(module);
    });

    it('应该能够批量注册模块', () => {
      const modules: IModule[] = [
        { name: 'module1' },
        { name: 'module2' },
      ];

      manager.registerAll(modules);

      const registry = manager.getRegistry();
      expect(registry.has('module1')).toBe(true);
      expect(registry.has('module2')).toBe(true);
    });
  });

  describe('initializeAll', () => {
    it('应该按依赖顺序初始化模块', async () => {
      const initOrder: string[] = [];

      const module1: IModule = {
        name: 'module1',
        async init() {
          initOrder.push('module1');
        },
      };

      const module2: IModule = {
        name: 'module2',
        dependencies: ['module1'],
        async init() {
          initOrder.push('module2');
        },
      };

      manager.register(module1);
      manager.register(module2);

      await manager.initializeAll();

      expect(initOrder).toEqual(['module1', 'module2']);
    });

    it('应该检测循环依赖', async () => {
      const module1: IModule = {
        name: 'module1',
        dependencies: ['module2'],
      };

      const module2: IModule = {
        name: 'module2',
        dependencies: ['module1'],
      };

      manager.register(module1);
      manager.register(module2);

      await expect(manager.initializeAll()).rejects.toThrow('Circular dependency');
    });

    it('应该检测缺失的依赖', async () => {
      const module: IModule = {
        name: 'module',
        dependencies: ['missing-module'],
      };

      manager.register(module);

      await expect(manager.initializeAll()).rejects.toThrow('missing dependencies');
    });
  });

  describe('destroyAll', () => {
    it('应该按相反顺序销毁模块', async () => {
      const destroyOrder: string[] = [];

      const module1: IModule = {
        name: 'module1',
        async destroy() {
          destroyOrder.push('module1');
        },
      };

      const module2: IModule = {
        name: 'module2',
        async destroy() {
          destroyOrder.push('module2');
        },
      };

      manager.register(module1);
      manager.register(module2);
      await manager.initializeAll();

      await manager.destroyAll();

      expect(destroyOrder).toEqual(['module2', 'module1']);
    });
  });
});

