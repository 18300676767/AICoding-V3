"use strict";
/**
 * Session 管理器单元测试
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
const session_manager_1 = require("../../../../src/features/session/session-manager");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('SessionManager', () => {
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
            extensionContext: {
                globalStorageUri: {
                    fsPath: '/tmp/test',
                },
            },
        };
        injector.setContext(mockContext);
        manager = new session_manager_1.SessionManager();
    });
    describe('init', () => {
        it('应该能够初始化 Session 管理器', async () => {
            await manager.init(mockContext);
            const stateService = manager.getStateService();
            expect(stateService).toBeDefined();
            const persistenceService = manager.getPersistenceService();
            expect(persistenceService).toBeDefined();
        });
        it('应该注册服务到依赖注入容器', async () => {
            await manager.init(mockContext);
            expect(mockContext.injector.has('session-state-service')).toBe(true);
            expect(mockContext.injector.has('session-persistence-service')).toBe(true);
        });
        it('应该监听 Session 相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('session:create', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('session:activate', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('session:close', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('session:delete', expect.any(Function));
        });
        it('应该在没有活跃 Session 时创建默认 Session', async () => {
            await manager.init(mockContext);
            const stateService = manager.getStateService();
            const activeSession = stateService?.getActiveSession();
            expect(activeSession).toBeDefined();
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 Session 管理器', async () => {
            await manager.init(mockContext);
            await manager.destroy();
            // 验证没有抛出错误
            expect(() => manager.destroy()).not.toThrow();
        });
        it('应该保存 Session 数据', async () => {
            await manager.init(mockContext);
            const stateService = manager.getStateService();
            stateService?.createSession('Test Session');
            const persistenceService = manager.getPersistenceService();
            const saveSpy = jest.spyOn(persistenceService, 'saveSessions');
            await manager.destroy();
            expect(saveSpy).toHaveBeenCalled();
        });
    });
    describe('事件处理', () => {
        beforeEach(async () => {
            await manager.init(mockContext);
        });
        it('应该处理 Session 创建事件', async () => {
            const stateService = manager.getStateService();
            const createSpy = jest.spyOn(stateService, 'createSession');
            mockContext.eventBus.emit('session:create', {
                name: 'New Session',
                workspaceRoot: '/path/to/workspace',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(createSpy).toHaveBeenCalledWith('New Session', '/path/to/workspace');
        });
        it('应该处理 Session 激活事件', async () => {
            const stateService = manager.getStateService();
            const sessionId = stateService?.createSession('Test Session') || '';
            const setActiveSpy = jest.spyOn(stateService, 'setActiveSession');
            mockContext.eventBus.emit('session:activate', {
                sessionId,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(setActiveSpy).toHaveBeenCalledWith(sessionId);
        });
        it('应该处理 Session 关闭事件', async () => {
            const stateService = manager.getStateService();
            const sessionId = stateService?.createSession('Test Session') || '';
            const closeSpy = jest.spyOn(stateService, 'closeSession');
            mockContext.eventBus.emit('session:close', {
                sessionId,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(closeSpy).toHaveBeenCalledWith(sessionId);
        });
        it('应该处理 Session 删除事件', async () => {
            const stateService = manager.getStateService();
            const sessionId = stateService?.createSession('Test Session') || '';
            const deleteSpy = jest.spyOn(stateService, 'deleteSession');
            mockContext.eventBus.emit('session:delete', {
                sessionId,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(deleteSpy).toHaveBeenCalledWith(sessionId);
        });
    });
    describe('getStateService', () => {
        it('应该返回 Session 状态服务', async () => {
            await manager.init(mockContext);
            const stateService = manager.getStateService();
            expect(stateService).toBeDefined();
        });
    });
    describe('getPersistenceService', () => {
        it('应该返回 Session 持久化服务', async () => {
            await manager.init(mockContext);
            const persistenceService = manager.getPersistenceService();
            expect(persistenceService).toBeDefined();
        });
    });
});
//# sourceMappingURL=session-manager.test.js.map