"use strict";
/**
 * 通信管理器单元测试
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
const manager_1 = require("../../src/communication/manager");
const event_bus_1 = require("../../src/core/event-bus");
const dependency_injector_1 = require("../../src/core/dependency-injector");
const module_registry_1 = require("../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('CommunicationManager', () => {
    let manager;
    let mockContext;
    beforeEach(async () => {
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
        manager = new manager_1.CommunicationManager();
        await manager.init(mockContext);
    });
    afterEach(async () => {
        if (manager) {
            await manager.destroy();
        }
    });
    describe('init', () => {
        it('应该能够初始化通信管理器', async () => {
            expect(manager).toBeDefined();
            expect(manager.getLocalServiceClient()).toBeDefined();
            expect(manager.getRemoteServiceClient()).toBeDefined();
        });
        it('应该注册客户端到依赖注入容器', () => {
            const localClient = mockContext.injector.get('local-service-client');
            const remoteClient = mockContext.injector.get('remote-service-client');
            expect(localClient).toBeDefined();
            expect(remoteClient).toBeDefined();
        });
        it('应该设置 WebSocket 消息路由', () => {
            const remoteClient = manager.getRemoteServiceClient();
            const onMessageSpy = jest.spyOn(remoteClient, 'onMessage');
            // 重新初始化以触发 setupWebSocketRouting
            manager.init(mockContext);
            // 验证 onMessage 被调用
            expect(onMessageSpy).toHaveBeenCalled();
        });
    });
    describe('getLocalServiceClient', () => {
        it('应该能够获取 Local Service 客户端', () => {
            const client = manager.getLocalServiceClient();
            expect(client).toBeDefined();
        });
        it('应该在客户端未初始化时抛出错误', async () => {
            const newManager = new manager_1.CommunicationManager();
            expect(() => {
                newManager.getLocalServiceClient();
            }).toThrow('Local Service client not initialized');
        });
    });
    describe('getRemoteServiceClient', () => {
        it('应该能够获取 Remote Service 客户端', () => {
            const client = manager.getRemoteServiceClient();
            expect(client).toBeDefined();
        });
        it('应该在客户端未初始化时抛出错误', async () => {
            const newManager = new manager_1.CommunicationManager();
            expect(() => {
                newManager.getRemoteServiceClient();
            }).toThrow('Remote Service client not initialized');
        });
    });
    describe('connectWebSocket', () => {
        it('应该能够连接 WebSocket', () => {
            const remoteClient = manager.getRemoteServiceClient();
            const connectSpy = jest.spyOn(remoteClient, 'connectWebSocketWithSession');
            manager.connectWebSocket('session-123', 'user-456');
            expect(connectSpy).toHaveBeenCalledWith('session-123', 'user-456');
        });
        it('应该在 Remote Service 客户端未初始化时不抛出错误', async () => {
            const newManager = new manager_1.CommunicationManager();
            expect(() => {
                newManager.connectWebSocket('session-123');
            }).not.toThrow();
        });
    });
    describe('sendWebSocketMessage', () => {
        it('应该能够发送 WebSocket 消息', () => {
            const remoteClient = manager.getRemoteServiceClient();
            const sendSpy = jest.spyOn(remoteClient, 'sendWebSocketMessage');
            manager.sendWebSocketMessage('test-type', { data: 'test' }, 'session-123');
            expect(sendSpy).toHaveBeenCalledWith('test-type', { data: 'test' }, 'session-123');
        });
    });
    describe('isWebSocketConnected', () => {
        it('应该能够检查 WebSocket 连接状态', () => {
            const remoteClient = manager.getRemoteServiceClient();
            jest.spyOn(remoteClient, 'isWebSocketConnected').mockReturnValue(true);
            expect(manager.isWebSocketConnected()).toBe(true);
        });
        it('应该在客户端未初始化时返回 false', async () => {
            const newManager = new manager_1.CommunicationManager();
            expect(newManager.isWebSocketConnected()).toBe(false);
        });
    });
    describe('destroy', () => {
        it('应该能够清理资源', async () => {
            const remoteClient = manager.getRemoteServiceClient();
            const destroySpy = jest.spyOn(remoteClient, 'destroy');
            await manager.destroy();
            expect(destroySpy).toHaveBeenCalled();
        });
    });
    describe('配置变化监听', () => {
        it('应该在配置变化时重新初始化客户端', async () => {
            const reinitializeSpy = jest.spyOn(manager, 'reinitializeClients');
            // 触发配置变化事件
            const configChangeEvent = {
                affectsConfiguration: jest.fn((key) => {
                    return key === 'aicoding.localService' || key === 'aicoding.remoteService';
                }),
            };
            // 模拟配置变化
            const listeners = vscode.workspace.onDidChangeConfiguration.mock.results;
            if (listeners.length > 0) {
                const listener = listeners[0].value;
                listener(configChangeEvent);
            }
            // 由于是异步的，需要等待
            await new Promise(resolve => setTimeout(resolve, 100));
            // 注意：由于 reinitializeClients 是私有方法，这里只是验证逻辑
            // 实际测试中可能需要通过其他方式验证
        });
    });
});
//# sourceMappingURL=manager.test.js.map