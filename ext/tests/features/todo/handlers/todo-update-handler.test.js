"use strict";
/**
 * Todo 更新处理器单元测试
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
const todo_update_handler_1 = require("../../../../src/features/todo/handlers/todo-update-handler");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('TodoUpdateHandler', () => {
    let handler;
    let mockContext;
    let mockStateService;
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
        // Mock Todo State Service
        mockStateService = {
            updateTodo: jest.fn(),
            getTodo: jest.fn().mockReturnValue({
                id: '1',
                content: 'Task 1',
                status: 'pending',
            }),
        };
        injector.register('todo-state-service', mockStateService);
        handler = new todo_update_handler_1.TodoUpdateHandler(mockContext);
    });
    describe('handle', () => {
        it('应该能够处理 Todo 更新', async () => {
            mockContext.eventBus.emit('todo:handler:update', {
                id: '1',
                status: 'completed',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(mockStateService.updateTodo).toHaveBeenCalledWith('1', {
                status: 'completed',
            });
        });
        it('应该发送 Todo 更新处理事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            mockContext.eventBus.emit('todo:handler:update', {
                id: '1',
                status: 'completed',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(eventSpy).toHaveBeenCalledWith('todo:update:processed', expect.objectContaining({
                id: '1',
            }));
        });
        it('应该在 Todo 不存在时发送错误事件', async () => {
            mockStateService.getTodo.mockReturnValue(undefined);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            mockContext.eventBus.emit('todo:handler:update', {
                id: 'non-existent-id',
                status: 'completed',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(eventSpy).toHaveBeenCalledWith('todo:update:error', expect.objectContaining({
                id: 'non-existent-id',
            }));
        });
    });
});
//# sourceMappingURL=todo-update-handler.test.js.map