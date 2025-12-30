"use strict";
/**
 * 依赖注入容器单元测试
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const dependency_injector_1 = require("../../src/core/dependency-injector");
const event_bus_1 = require("../../src/core/event-bus");
const module_registry_1 = require("../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('DependencyInjector', () => {
    let injector;
    let mockContext;
    beforeEach(() => {
        injector = new dependency_injector_1.DependencyInjector();
        mockContext = {
            eventBus: new event_bus_1.EventBus(),
            injector: injector,
            registry: new module_registry_1.ModuleRegistry(),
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
            const newInjector = new dependency_injector_1.DependencyInjector();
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
            const newInjector = new dependency_injector_1.DependencyInjector();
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
//# sourceMappingURL=dependency-injector.test.js.map