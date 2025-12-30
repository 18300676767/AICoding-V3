"use strict";
/**
 * 用户服务单元测试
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
const user_service_1 = require("../../../../src/features/user/services/user-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
describe('UserService', () => {
    let service;
    let mockContext;
    let tempDir;
    beforeEach(() => {
        const eventBus = new event_bus_1.EventBus();
        const injector = new dependency_injector_1.DependencyInjector();
        const registry = new module_registry_1.ModuleRegistry();
        // 创建临时目录
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'user-test-'));
        // Mock extensionContext
        const mockExtensionContext = {
            globalStorageUri: {
                fsPath: tempDir,
            },
        };
        mockContext = {
            eventBus,
            injector,
            registry,
            vscode: vscode,
            extensionContext: mockExtensionContext,
        };
        injector.setContext(mockContext);
        service = new user_service_1.UserService(mockContext);
    });
    afterEach(() => {
        // 清理临时目录
        if (fs.existsSync(tempDir)) {
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
    });
    describe('login', () => {
        it('应该能够登录用户', async () => {
            const success = await service.login('user1', 'password123');
            expect(success).toBe(true);
            const currentUser = service.getCurrentUser();
            expect(currentUser).toBeDefined();
            expect(currentUser?.userId).toBe('user1');
            expect(currentUser?.isLoggedIn).toBe(true);
        });
        it('应该验证密码', async () => {
            await service.createUser('user1', 'username1', 'password123');
            const success = await service.login('user1', 'wrong-password');
            expect(success).toBe(false);
        });
        it('应该发送登录成功事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.login('user1', 'password123');
            expect(eventSpy).toHaveBeenCalledWith('user:logged-in', expect.objectContaining({
                userId: 'user1',
            }));
        });
        it('应该确保只有一个用户登录', async () => {
            await service.login('user1', 'password123');
            await service.login('user2', 'password456');
            const user1 = service.getUser('user1');
            const user2 = service.getUser('user2');
            expect(user1?.isLoggedIn).toBe(false);
            expect(user2?.isLoggedIn).toBe(true);
        });
        it('应该更新最后活动时间', async () => {
            await service.login('user1', 'password123');
            const user1 = service.getUser('user1');
            // 等待一小段时间
            await new Promise(resolve => setTimeout(resolve, 10));
            await service.login('user1', 'password123');
            const user1Updated = service.getUser('user1');
            expect(user1Updated?.lastActiveTime).not.toBe(user1?.lastActiveTime);
        });
    });
    describe('logout', () => {
        it('应该能够登出用户', async () => {
            await service.login('user1', 'password123');
            await service.logout('user1');
            const user = service.getUser('user1');
            expect(user?.isLoggedIn).toBe(false);
        });
        it('应该发送登出事件', async () => {
            await service.login('user1', 'password123');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.logout('user1');
            expect(eventSpy).toHaveBeenCalledWith('user:logged-out', expect.objectContaining({
                userId: 'user1',
            }));
        });
        it('应该清除当前用户（如果登出的是当前用户）', async () => {
            await service.login('user1', 'password123');
            await service.logout('user1');
            const currentUser = service.getCurrentUser();
            expect(currentUser).toBeNull();
        });
    });
    describe('getCurrentUser', () => {
        it('应该返回当前登录用户', async () => {
            await service.login('user1', 'password123');
            const currentUser = service.getCurrentUser();
            expect(currentUser).toBeDefined();
            expect(currentUser?.userId).toBe('user1');
        });
        it('应该在没有任何用户登录时返回 null', () => {
            const currentUser = service.getCurrentUser();
            expect(currentUser).toBeNull();
        });
    });
    describe('getUser', () => {
        it('应该能够获取用户', async () => {
            await service.createUser('user1', 'username1');
            const user = service.getUser('user1');
            expect(user).toBeDefined();
            expect(user?.userId).toBe('user1');
        });
        it('应该在用户不存在时返回 null', () => {
            const user = service.getUser('non-existent-user');
            expect(user).toBeNull();
        });
    });
    describe('getAllUsers', () => {
        it('应该返回所有用户', async () => {
            await service.createUser('user1', 'username1');
            await service.createUser('user2', 'username2');
            const users = service.getAllUsers();
            expect(users).toHaveLength(2);
        });
    });
    describe('updateUser', () => {
        it('应该能够更新用户信息', async () => {
            await service.createUser('user1', 'username1');
            await service.updateUser('user1', { username: 'updated-username' });
            const user = service.getUser('user1');
            expect(user?.username).toBe('updated-username');
        });
        it('应该在用户不存在时抛出错误', async () => {
            await expect(service.updateUser('non-existent-user', { username: 'new-name' })).rejects.toThrow();
        });
        it('应该发送用户更新事件', async () => {
            await service.createUser('user1', 'username1');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.updateUser('user1', { username: 'updated' });
            expect(eventSpy).toHaveBeenCalledWith('user:updated', expect.objectContaining({
                userId: 'user1',
            }));
        });
    });
    describe('createUser', () => {
        it('应该能够创建用户', async () => {
            await service.createUser('user1', 'username1', 'password123');
            const user = service.getUser('user1');
            expect(user).toBeDefined();
            expect(user?.username).toBe('username1');
        });
        it('应该在用户已存在时抛出错误', async () => {
            await service.createUser('user1', 'username1');
            await expect(service.createUser('user1', 'username2')).rejects.toThrow('already exists');
        });
        it('应该发送用户创建事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.createUser('user1', 'username1');
            expect(eventSpy).toHaveBeenCalledWith('user:created', expect.objectContaining({
                userId: 'user1',
            }));
        });
    });
    describe('deleteUser', () => {
        it('应该能够删除用户', async () => {
            await service.createUser('user1', 'username1');
            await service.deleteUser('user1');
            const user = service.getUser('user1');
            expect(user).toBeNull();
        });
        it('应该发送用户删除事件', async () => {
            await service.createUser('user1', 'username1');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.deleteUser('user1');
            expect(eventSpy).toHaveBeenCalledWith('user:deleted', expect.objectContaining({
                userId: 'user1',
            }));
        });
        it('应该清除当前用户（如果删除的是当前用户）', async () => {
            await service.login('user1', 'password123');
            await service.deleteUser('user1');
            const currentUser = service.getCurrentUser();
            expect(currentUser).toBeNull();
        });
    });
    describe('isLoggedIn', () => {
        it('应该检查用户是否已登录', async () => {
            await service.login('user1', 'password123');
            expect(service.isLoggedIn('user1')).toBe(true);
            expect(service.isLoggedIn('user2')).toBe(false);
        });
        it('应该检查当前用户是否已登录', async () => {
            expect(service.isLoggedIn()).toBe(false);
            await service.login('user1', 'password123');
            expect(service.isLoggedIn()).toBe(true);
        });
    });
});
//# sourceMappingURL=user-service.test.js.map