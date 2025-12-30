"use strict";
/**
 * Sidebar 管理器单元测试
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
const sidebar_manager_1 = require("../../../../src/ui/managers/sidebar-manager");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('SidebarManager', () => {
    let manager;
    let mockContext;
    let mockExtensionContext;
    beforeEach(() => {
        const eventBus = new event_bus_1.EventBus();
        const injector = new dependency_injector_1.DependencyInjector();
        const registry = new module_registry_1.ModuleRegistry();
        mockExtensionContext = {
            extensionUri: vscode.Uri.file('/test/extension'),
            subscriptions: [],
        };
        mockContext = {
            eventBus,
            injector,
            registry,
            vscode: {
                ...vscode,
                window: {
                    registerWebviewViewProvider: jest.fn().mockReturnValue({
                        dispose: jest.fn(),
                    }),
                    showInformationMessage: jest.fn(),
                },
                commands: {
                    executeCommand: jest.fn(),
                },
            },
            extensionContext: mockExtensionContext,
        };
        injector.setContext(mockContext);
        manager = new sidebar_manager_1.SidebarManager();
    });
    describe('init', () => {
        it('应该能够初始化 Sidebar 管理器', async () => {
            await manager.init(mockContext);
            const provider = manager.getProvider();
            expect(provider).toBeDefined();
        });
        it('应该在缺少 ExtensionContext 时抛出错误', async () => {
            const contextWithoutExtension = {
                ...mockContext,
                extensionContext: undefined,
            };
            await expect(manager.init(contextWithoutExtension)).rejects.toThrow('ExtensionContext is required');
        });
        it('应该注册侧边栏视图提供者', async () => {
            const registerSpy = jest.spyOn(mockContext.vscode.window, 'registerWebviewViewProvider');
            await manager.init(mockContext);
            expect(registerSpy).toHaveBeenCalled();
        });
        it('应该监听侧边栏相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('ui:sidebar:show', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('ui:sidebar:hide', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('ui:sidebar:message', expect.any(Function));
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 Sidebar 管理器', async () => {
            await manager.init(mockContext);
            const provider = manager.getProvider();
            const disposeSpy = jest.spyOn(provider, 'dispose');
            await manager.destroy();
            expect(disposeSpy).toHaveBeenCalled();
        });
    });
    describe('show', () => {
        it('应该能够显示侧边栏', async () => {
            await manager.init(mockContext);
            const executeCommandSpy = jest.spyOn(mockContext.vscode.commands, 'executeCommand');
            manager.show();
            expect(executeCommandSpy).toHaveBeenCalledWith('aicodingMainView.focus');
        });
        it('应该在上下文不存在时不执行操作', () => {
            expect(() => {
                manager.show();
            }).not.toThrow();
        });
    });
    describe('hide', () => {
        it('应该能够隐藏侧边栏', async () => {
            await manager.init(mockContext);
            const executeCommandSpy = jest.spyOn(mockContext.vscode.commands, 'executeCommand');
            manager.hide();
            expect(executeCommandSpy).toHaveBeenCalledWith('workbench.action.toggleSidebarVisibility');
        });
    });
    describe('sendMessage', () => {
        it('应该能够发送消息到侧边栏', async () => {
            await manager.init(mockContext);
            const provider = manager.getProvider();
            const postMessageSpy = jest.spyOn(provider, 'postMessage');
            const message = { type: 'TEST_MESSAGE', data: 'test' };
            manager.sendMessage(message);
            expect(postMessageSpy).toHaveBeenCalledWith(message);
        });
        it('应该在提供者不存在时不发送消息', () => {
            expect(() => {
                manager.sendMessage({ type: 'TEST_MESSAGE' });
            }).not.toThrow();
        });
    });
    describe('事件处理', () => {
        beforeEach(async () => {
            await manager.init(mockContext);
        });
        it('应该处理显示事件', () => {
            const showSpy = jest.spyOn(manager, 'show');
            mockContext.eventBus.emit('ui:sidebar:show');
            expect(showSpy).toHaveBeenCalled();
        });
        it('应该处理隐藏事件', () => {
            const hideSpy = jest.spyOn(manager, 'hide');
            mockContext.eventBus.emit('ui:sidebar:hide');
            expect(hideSpy).toHaveBeenCalled();
        });
        it('应该处理消息事件', () => {
            const sendMessageSpy = jest.spyOn(manager, 'sendMessage');
            const message = { type: 'TEST_MESSAGE' };
            mockContext.eventBus.emit('ui:sidebar:message', message);
            expect(sendMessageSpy).toHaveBeenCalledWith(message);
        });
    });
    describe('getProvider', () => {
        it('应该返回侧边栏提供者', async () => {
            await manager.init(mockContext);
            const provider = manager.getProvider();
            expect(provider).toBeDefined();
        });
        it('应该在未初始化时返回 null', () => {
            const provider = manager.getProvider();
            expect(provider).toBeNull();
        });
    });
});
//# sourceMappingURL=sidebar-manager.test.js.map