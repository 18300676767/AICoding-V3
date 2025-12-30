"use strict";
/**
 * User 管理器单元测试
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
const user_manager_1 = require("../../../../src/features/user/user-manager");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('UserManager', () => {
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
            vscode: {
                ...vscode,
                window: {
                    showInformationMessage: jest.fn(),
                    showErrorMessage: jest.fn(),
                },
            },
            extensionContext: {
                globalStorageUri: {
                    fsPath: '/tmp/test',
                },
            },
        };
        injector.setContext(mockContext);
        manager = new user_manager_1.UserManager();
    });
    describe('init', () => {
        it('应该能够初始化 User 管理器', async () => {
            await manager.init(mockContext);
            const userService = manager.getUserService();
            expect(userService).toBeDefined();
        });
        it('应该注册服务到依赖注入容器', async () => {
            await manager.init(mockContext);
            expect(mockContext.injector.has('user-service')).toBe(true);
        });
        it('应该监听用户相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('user:action:login', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('user:action:logout', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('user:action:create', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('user:action:update', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('user:action:delete', expect.any(Function));
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 User 管理器', async () => {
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
        it('应该处理用户登录事件', async () => {
            const userService = manager.getUserService();
            const loginSpy = jest.spyOn(userService, 'login').mockResolvedValue(true);
            const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');
            mockContext.eventBus.emit('user:action:login', {
                userId: 'user1',
                password: 'password123',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(loginSpy).toHaveBeenCalledWith('user1', 'password123');
            expect(showInfoSpy).toHaveBeenCalled();
        });
        it('应该在登录失败时显示错误', async () => {
            const userService = manager.getUserService();
            jest.spyOn(userService, 'login').mockResolvedValue(false);
            const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');
            mockContext.eventBus.emit('user:action:login', {
                userId: 'user1',
                password: 'wrong-password',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(showErrorSpy).toHaveBeenCalled();
        });
        it('应该处理用户登出事件', async () => {
            const userService = manager.getUserService();
            const logoutSpy = jest.spyOn(userService, 'logout').mockResolvedValue();
            const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');
            mockContext.eventBus.emit('user:action:logout', {
                userId: 'user1',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(logoutSpy).toHaveBeenCalledWith('user1');
            expect(showInfoSpy).toHaveBeenCalled();
        });
        it('应该处理用户创建事件', async () => {
            const userService = manager.getUserService();
            const createSpy = jest.spyOn(userService, 'createUser').mockResolvedValue();
            const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');
            mockContext.eventBus.emit('user:action:create', {
                userId: 'user1',
                username: 'username1',
                password: 'password123',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(createSpy).toHaveBeenCalledWith('user1', 'username1', 'password123');
            expect(showInfoSpy).toHaveBeenCalled();
        });
        it('应该处理用户更新事件', async () => {
            const userService = manager.getUserService();
            const updateSpy = jest.spyOn(userService, 'updateUser').mockResolvedValue();
            const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');
            mockContext.eventBus.emit('user:action:update', {
                userId: 'user1',
                updates: { username: 'updated-username' },
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(updateSpy).toHaveBeenCalledWith('user1', { username: 'updated-username' });
            expect(showInfoSpy).toHaveBeenCalled();
        });
        it('应该处理用户删除事件', async () => {
            const userService = manager.getUserService();
            const deleteSpy = jest.spyOn(userService, 'deleteUser').mockResolvedValue();
            const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');
            mockContext.eventBus.emit('user:action:delete', {
                userId: 'user1',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(deleteSpy).toHaveBeenCalledWith('user1');
            expect(showInfoSpy).toHaveBeenCalled();
        });
    });
    describe('getUserService', () => {
        it('应该返回用户服务', async () => {
            await manager.init(mockContext);
            const userService = manager.getUserService();
            expect(userService).toBeDefined();
        });
    });
});
//# sourceMappingURL=user-manager.test.js.map