"use strict";
/**
 * Todo 管理器单元测试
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
const todo_manager_1 = require("../../../../src/features/todo/todo-manager");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('TodoManager', () => {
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
        manager = new todo_manager_1.TodoManager();
    });
    describe('init', () => {
        it('应该能够初始化 Todo 管理器', async () => {
            await manager.init(mockContext);
            const stateService = manager.getStateService();
            expect(stateService).toBeDefined();
        });
        it('应该注册服务到依赖注入容器', async () => {
            await manager.init(mockContext);
            expect(mockContext.injector.has('todo-state-service')).toBe(true);
        });
        it('应该监听 Todo 相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('todo:list', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('todo:update', expect.any(Function));
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 Todo 管理器', async () => {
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
        it('应该处理 Todo 列表事件', async () => {
            const listHandler = manager.getListHandler();
            const handleSpy = jest.spyOn(listHandler, 'handle');
            mockContext.eventBus.emit('todo:list', {
                items: [
                    { id: '1', content: 'Task 1', status: 'pending' },
                ],
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(handleSpy).toHaveBeenCalled();
        });
        it('应该处理 Todo 更新事件', async () => {
            const updateHandler = manager.getUpdateHandler();
            const handleSpy = jest.spyOn(updateHandler, 'handle');
            mockContext.eventBus.emit('todo:update', {
                id: '1',
                status: 'completed',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(handleSpy).toHaveBeenCalled();
        });
    });
    describe('getStateService', () => {
        it('应该返回 Todo 状态服务', async () => {
            await manager.init(mockContext);
            const stateService = manager.getStateService();
            expect(stateService).toBeDefined();
        });
    });
});
//# sourceMappingURL=todo-manager.test.js.map