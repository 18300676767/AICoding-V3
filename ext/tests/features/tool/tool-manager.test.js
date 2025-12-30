"use strict";
/**
 * Tool 管理器单元测试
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
const tool_manager_1 = require("../../../../src/features/tool/tool-manager");
const tool_registry_1 = require("../../../../src/features/tool/services/tool-registry");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('ToolManager', () => {
    let manager;
    let mockContext;
    beforeEach(() => {
        const eventBus = new event_bus_1.EventBus();
        const injector = new dependency_injector_1.DependencyInjector();
        const registry = new module_registry_1.ModuleRegistry();
        mockContext = {
            eventBus,
            injector,
            registry,
            vscode: vscode,
        };
        injector.setContext(mockContext);
        manager = new tool_manager_1.ToolManager();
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
            const clearSpy = jest.spyOn(registry, 'clear');
            await manager.destroy();
            expect(clearSpy).toHaveBeenCalled();
        });
    });
    describe('事件处理', () => {
        beforeEach(async () => {
            await manager.init(mockContext);
        });
        it('应该处理工具注册事件', () => {
            const tool = {
                name: 'test-tool',
                description: 'Test tool',
                category: tool_registry_1.ToolCategory.FILE,
                architecture: tool_registry_1.ToolArchitecture.LOCAL,
                parameters: {},
            };
            const registry = manager.getRegistry();
            const registerSpy = jest.spyOn(registry, 'register');
            mockContext.eventBus.emit('tool:register', { tool });
            expect(registerSpy).toHaveBeenCalledWith(tool);
        });
        it('应该处理工具执行事件', async () => {
            const executor = manager.getExecutor();
            const executeSpy = jest.spyOn(executor, 'execute').mockResolvedValue({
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
            jest.spyOn(executor, 'execute').mockResolvedValue({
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
            const searchSpy = jest.spyOn(registry, 'search').mockReturnValue([]);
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
//# sourceMappingURL=tool-manager.test.js.map