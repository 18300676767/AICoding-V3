/**
 * 依赖注入容器单元测试
 */

import { DependencyInjector } from '../../src/core/dependency-injector';
import { ModuleContext } from '../../src/core/types';
import { EventBus } from '../../src/core/event-bus';
import { ModuleRegistry } from '../../src/core/module-registry';
import * as vscode from 'vscode';

describe('DependencyInjector', () => {
  let injector: DependencyInjector;
  let mockContext: ModuleContext;

  beforeEach(() => {
    injector = new DependencyInjector();
    
    mockContext = {
      eventBus: new EventBus(),
      injector: injector,
      registry: new ModuleRegistry(),
      vscode: vscode,
    };

    injector.setContext(mockContext);
  });

  afterEach(() => {
    injector.clear();
  });

  describe('register/get', () => {
    it('应该能够注册和获取服务实例', () => {
      const service = { name: 'test-service' };
      injector.register('test-service', service);

      const retrieved = injector.get('test-service');
      expect(retrieved).toBe(service);
    });

    it('应该能够注册和获取多个服务', () => {
      const service1 = { name: 'service1' };
      const service2 = { name: 'service2' };

      injector.register('service1', service1);
      injector.register('service2', service2);

      expect(injector.get('service1')).toBe(service1);
      expect(injector.get('service2')).toBe(service2);
    });

    it('应该在没有注册服务时抛出错误', () => {
      expect(() => {
        injector.get('non-existent-service');
      }).toThrow('Service "non-existent-service" not found');
    });
  });

  describe('registerFactory', () => {
    it('应该能够注册服务工厂', () => {
      const factory = jest.fn().mockReturnValue({ name: 'factory-service' });
      injector.registerFactory('factory-service', factory);

      const service = injector.get('factory-service');
      expect(factory).toHaveBeenCalledWith(mockContext);
      expect(service).toEqual({ name: 'factory-service' });
    });

    it('应该每次调用工厂都创建新实例', () => {
      let counter = 0;
      const factory = jest.fn().mockImplementation(() => {
        return { id: counter++ };
      });

      injector.registerFactory('factory-service', factory);

      const service1 = injector.get('factory-service');
      const service2 = injector.get('factory-service');

      expect(service1).not.toBe(service2);
      expect(service1.id).toBe(0);
      expect(service2.id).toBe(1);
    });

    it('应该在未设置上下文时抛出错误', () => {
      const newInjector = new DependencyInjector();
      const factory = () => ({ name: 'test' });

      expect(() => {
        newInjector.registerFactory('test', factory);
      }).toThrow('ModuleContext must be set before registering factories');
    });
  });

  describe('registerSingleton', () => {
    it('应该能够注册单例服务', () => {
      let counter = 0;
      const factory = jest.fn().mockImplementation(() => {
        return { id: counter++ };
      });

      injector.registerSingleton('singleton-service', factory);

      const service1 = injector.get('singleton-service');
      const service2 = injector.get('singleton-service');

      expect(service1).toBe(service2);
      expect(factory).toHaveBeenCalledTimes(1);
      expect(service1.id).toBe(0);
    });

    it('应该在未设置上下文时抛出错误', () => {
      const newInjector = new DependencyInjector();
      const factory = () => ({ name: 'test' });

      expect(() => {
        newInjector.registerSingleton('test', factory);
      }).toThrow('ModuleContext must be set before registering singletons');
    });
  });

  describe('has', () => {
    it('应该正确检查服务是否存在', () => {
      expect(injector.has('test-service')).toBe(false);

      injector.register('test-service', { name: 'test' });
      expect(injector.has('test-service')).toBe(true);
    });

    it('应该检查工厂服务是否存在', () => {
      injector.registerFactory('factory-service', () => ({ name: 'test' }));
      expect(injector.has('factory-service')).toBe(true);
    });

    it('应该检查单例服务是否存在', () => {
      injector.registerSingleton('singleton-service', () => ({ name: 'test' }));
      expect(injector.has('singleton-service')).toBe(true);
    });
  });

  describe('remove', () => {
    it('应该能够移除服务', () => {
      injector.register('test-service', { name: 'test' });
      expect(injector.has('test-service')).toBe(true);

      injector.remove('test-service');
      expect(injector.has('test-service')).toBe(false);
    });

    it('应该能够移除工厂服务', () => {
      injector.registerFactory('factory-service', () => ({ name: 'test' }));
      injector.remove('factory-service');
      expect(injector.has('factory-service')).toBe(false);
    });

    it('应该能够移除单例服务', () => {
      injector.registerSingleton('singleton-service', () => ({ name: 'test' }));
      injector.remove('singleton-service');
      expect(injector.has('singleton-service')).toBe(false);
    });
  });

  describe('clear', () => {
    it('应该能够清除所有服务', () => {
      injector.register('service1', { name: 'service1' });
      injector.register('service2', { name: 'service2' });
      injector.registerFactory('factory1', () => ({ name: 'factory1' }));

      injector.clear();

      expect(injector.has('service1')).toBe(false);
      expect(injector.has('service2')).toBe(false);
      expect(injector.has('factory1')).toBe(false);
    });
  });

  describe('getServiceNames', () => {
    it('应该返回所有已注册的服务名称', () => {
      injector.register('service1', { name: 'service1' });
      injector.register('service2', { name: 'service2' });
      injector.registerFactory('factory1', () => ({ name: 'factory1' }));
      injector.registerSingleton('singleton1', () => ({ name: 'singleton1' }));

      const names = injector.getServiceNames();
      expect(names).toContain('service1');
      expect(names).toContain('service2');
      expect(names).toContain('factory1');
      expect(names).toContain('singleton1');
    });
  });

  describe('优先级', () => {
    it('应该优先返回已注册的实例', () => {
      const instance = { name: 'instance' };
      injector.register('test-service', instance);
      injector.registerFactory('test-service', () => ({ name: 'factory' }));

      const service = injector.get('test-service');
      expect(service).toBe(instance);
    });

    it('应该优先使用已注册的实例而不是单例', () => {
      const instance = { name: 'instance' };
      injector.register('test-service', instance);
      injector.registerSingleton('test-service', () => ({ name: 'singleton' }));

      const service = injector.get('test-service');
      expect(service).toBe(instance);
    });
  });
});

