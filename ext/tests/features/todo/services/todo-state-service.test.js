"use strict";
/**
 * Todo 状态服务单元测试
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
const todo_state_service_1 = require("../../../../src/features/todo/services/todo-state-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('TodoStateService', () => {
    let service;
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
        service = new todo_state_service_1.TodoStateService(mockContext);
    });
    describe('setTodos', () => {
        it('应该能够设置 Todo 列表', () => {
            const todos = [
                { id: '1', content: 'Task 1', status: 'pending' },
                { id: '2', content: 'Task 2', status: 'completed' },
            ];
            service.setTodos(todos);
            const allTodos = service.getAllTodos();
            expect(allTodos).toHaveLength(2);
        });
        it('应该发送 Todo 列表更新事件', () => {
            const todos = [
                { id: '1', content: 'Task 1', status: 'pending' },
            ];
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            service.setTodos(todos);
            expect(eventSpy).toHaveBeenCalledWith('todo:list:updated', expect.objectContaining({
                todos,
            }));
        });
    });
    describe('getAllTodos', () => {
        it('应该返回所有 Todo', () => {
            const todos = [
                { id: '1', content: 'Task 1', status: 'pending' },
                { id: '2', content: 'Task 2', status: 'completed' },
            ];
            service.setTodos(todos);
            const allTodos = service.getAllTodos();
            expect(allTodos).toHaveLength(2);
        });
        it('应该在没有任何 Todo 时返回空数组', () => {
            const allTodos = service.getAllTodos();
            expect(allTodos).toEqual([]);
        });
    });
    describe('getTodo', () => {
        it('应该能够获取 Todo', () => {
            const todos = [
                { id: '1', content: 'Task 1', status: 'pending' },
            ];
            service.setTodos(todos);
            const todo = service.getTodo('1');
            expect(todo).toBeDefined();
            expect(todo?.content).toBe('Task 1');
        });
        it('应该在 Todo 不存在时返回 undefined', () => {
            const todo = service.getTodo('non-existent-id');
            expect(todo).toBeUndefined();
        });
    });
    describe('updateTodo', () => {
        it('应该能够更新 Todo', () => {
            const todos = [
                { id: '1', content: 'Task 1', status: 'pending' },
            ];
            service.setTodos(todos);
            service.updateTodo('1', { status: 'completed' });
            const todo = service.getTodo('1');
            expect(todo?.status).toBe('completed');
        });
        it('应该发送 Todo 更新事件', () => {
            const todos = [
                { id: '1', content: 'Task 1', status: 'pending' },
            ];
            service.setTodos(todos);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            service.updateTodo('1', { status: 'completed' });
            expect(eventSpy).toHaveBeenCalledWith('todo:updated', expect.objectContaining({
                id: '1',
            }));
        });
        it('应该在 Todo 不存在时抛出错误', () => {
            expect(() => {
                service.updateTodo('non-existent-id', { status: 'completed' });
            }).toThrow('Todo not found');
        });
    });
    describe('getTodosByStatus', () => {
        it('应该根据状态获取 Todo', () => {
            const todos = [
                { id: '1', content: 'Task 1', status: 'pending' },
                { id: '2', content: 'Task 2', status: 'completed' },
                { id: '3', content: 'Task 3', status: 'pending' },
            ];
            service.setTodos(todos);
            const pendingTodos = service.getTodosByStatus('pending');
            expect(pendingTodos).toHaveLength(2);
            const completedTodos = service.getTodosByStatus('completed');
            expect(completedTodos).toHaveLength(1);
        });
    });
    describe('clearTodos', () => {
        it('应该能够清除所有 Todo', () => {
            const todos = [
                { id: '1', content: 'Task 1', status: 'pending' },
            ];
            service.setTodos(todos);
            service.clearTodos();
            const allTodos = service.getAllTodos();
            expect(allTodos).toHaveLength(0);
        });
        it('应该发送 Todo 列表清除事件', () => {
            const todos = [
                { id: '1', content: 'Task 1', status: 'pending' },
            ];
            service.setTodos(todos);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            service.clearTodos();
            expect(eventSpy).toHaveBeenCalledWith('todo:list:cleared');
        });
    });
});
//# sourceMappingURL=todo-state-service.test.js.map