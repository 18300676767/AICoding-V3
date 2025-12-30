"use strict";
/**
 * 集成管理器单元测试
 */
Object.defineProperty(exports, "__esModule", { value: true });
const integration_manager_1 = require("../../src/core/integration-manager");
describe('IntegrationManager', () => {
    let manager;
    let mockContext;
    beforeEach(() => {
        mockContext = {
            subscriptions: [],
        };
        manager = new integration_manager_1.IntegrationManager(mockContext);
    });
    afterEach(async () => {
        await manager.destroyAll();
    });
    describe('register', () => {
        it('应该能够注册模块', () => {
            const module = {
                name: 'test-module',
            };
            manager.register(module);
            const registry = manager.getRegistry();
            expect(registry.has('test-module')).toBe(true);
            expect(registry.get('test-module')).toBe(module);
        });
        it('应该能够批量注册模块', () => {
            const modules = [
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
            const initOrder = [];
            const module1 = {
                name: 'module1',
                async init() {
                    initOrder.push('module1');
                },
            };
            const module2 = {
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
            const module1 = {
                name: 'module1',
                dependencies: ['module2'],
            };
            const module2 = {
                name: 'module2',
                dependencies: ['module1'],
            };
            manager.register(module1);
            manager.register(module2);
            await expect(manager.initializeAll()).rejects.toThrow('Circular dependency');
        });
        it('应该检测缺失的依赖', async () => {
            const module = {
                name: 'module',
                dependencies: ['missing-module'],
            };
            manager.register(module);
            await expect(manager.initializeAll()).rejects.toThrow('missing dependencies');
        });
    });
    describe('destroyAll', () => {
        it('应该按相反顺序销毁模块', async () => {
            const destroyOrder = [];
            const module1 = {
                name: 'module1',
                async destroy() {
                    destroyOrder.push('module1');
                },
            };
            const module2 = {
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
//# sourceMappingURL=integration-manager.test.js.map