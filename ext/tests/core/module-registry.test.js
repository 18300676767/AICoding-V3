"use strict";
/**
 * 模块注册表单元测试
 */
Object.defineProperty(exports, "__esModule", { value: true });
const module_registry_1 = require("../../src/core/module-registry");
describe('ModuleRegistry', () => {
    let registry;
    beforeEach(() => {
        registry = new module_registry_1.ModuleRegistry();
    });
    afterEach(() => {
        registry.clear();
    });
    describe('register/get', () => {
        it('应该能够注册和获取模块', () => {
            const module = {
                name: 'test-module',
                version: '1.0.0',
            };
            registry.register(module);
            expect(registry.get('test-module')).toBe(module);
        });
        it('应该能够覆盖已注册的模块', () => {
            const module1 = { name: 'test-module', version: '1.0.0' };
            const module2 = { name: 'test-module', version: '2.0.0' };
            registry.register(module1);
            registry.register(module2);
            expect(registry.get('test-module')).toBe(module2);
        });
        it('应该能够获取所有模块', () => {
            const module1 = { name: 'module1' };
            const module2 = { name: 'module2' };
            registry.register(module1);
            registry.register(module2);
            const allModules = registry.getAll();
            expect(allModules).toHaveLength(2);
            expect(allModules).toContain(module1);
            expect(allModules).toContain(module2);
        });
        it('应该能够获取所有模块名称', () => {
            registry.register({ name: 'module1' });
            registry.register({ name: 'module2' });
            const names = registry.getModuleNames();
            expect(names).toContain('module1');
            expect(names).toContain('module2');
        });
    });
    describe('has', () => {
        it('应该正确检查模块是否存在', () => {
            expect(registry.has('test-module')).toBe(false);
            registry.register({ name: 'test-module' });
            expect(registry.has('test-module')).toBe(true);
        });
    });
    describe('dependencies', () => {
        it('应该能够获取模块的依赖', () => {
            const module = {
                name: 'test-module',
                dependencies: ['dep1', 'dep2'],
            };
            registry.register(module);
            const deps = registry.getDependencies('test-module');
            expect(deps).toEqual(['dep1', 'dep2']);
        });
        it('应该在没有依赖时返回空数组', () => {
            registry.register({ name: 'test-module' });
            const deps = registry.getDependencies('test-module');
            expect(deps).toEqual([]);
        });
        it('应该检查模块的所有依赖是否都已注册', () => {
            const depModule = { name: 'dep-module' };
            const module = {
                name: 'test-module',
                dependencies: ['dep-module'],
            };
            registry.register(depModule);
            registry.register(module);
            expect(registry.hasAllDependencies('test-module')).toBe(true);
        });
        it('应该检测缺失的依赖', () => {
            const module = {
                name: 'test-module',
                dependencies: ['missing-dep'],
            };
            registry.register(module);
            expect(registry.hasAllDependencies('test-module')).toBe(false);
        });
        it('应该获取缺失的依赖列表', () => {
            const module = {
                name: 'test-module',
                dependencies: ['dep1', 'dep2', 'dep3'],
            };
            registry.register(module);
            registry.register({ name: 'dep1' });
            const missing = registry.getMissingDependencies('test-module');
            expect(missing).toContain('dep2');
            expect(missing).toContain('dep3');
            expect(missing).not.toContain('dep1');
        });
    });
    describe('unregister', () => {
        it('应该能够移除模块', () => {
            registry.register({ name: 'test-module' });
            expect(registry.has('test-module')).toBe(true);
            registry.unregister('test-module');
            expect(registry.has('test-module')).toBe(false);
        });
    });
    describe('clear', () => {
        it('应该能够清除所有模块', () => {
            registry.register({ name: 'module1' });
            registry.register({ name: 'module2' });
            registry.clear();
            expect(registry.getAll()).toHaveLength(0);
        });
    });
    describe('getMetadata', () => {
        it('应该能够获取模块元数据', () => {
            const module = {
                name: 'test-module',
                version: '1.0.0',
                dependencies: ['dep1'],
            };
            registry.register(module);
            const metadata = registry.getMetadata('test-module');
            expect(metadata).toBeDefined();
            expect(metadata?.name).toBe('test-module');
            expect(metadata?.version).toBe('1.0.0');
            expect(metadata?.dependencies).toEqual(['dep1']);
            expect(metadata?.registeredAt).toBeGreaterThan(0);
        });
        it('应该在没有版本时使用默认版本', () => {
            registry.register({ name: 'test-module' });
            const metadata = registry.getMetadata('test-module');
            expect(metadata?.version).toBe('1.0.0');
        });
    });
});
//# sourceMappingURL=module-registry.test.js.map