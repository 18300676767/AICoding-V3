"use strict";
/**
 * Panel 管理器单元测试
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
const panel_manager_1 = require("../../../../src/ui/managers/panel-manager");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('PanelManager', () => {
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
                    createWebviewPanel: jest.fn().mockReturnValue({
                        webview: {
                            postMessage: jest.fn(),
                            onDidReceiveMessage: jest.fn(),
                        },
                        reveal: jest.fn(),
                        onDidDispose: jest.fn(),
                        dispose: jest.fn(),
                    }),
                },
                commands: {
                    registerCommand: jest.fn().mockReturnValue({
                        dispose: jest.fn(),
                    }),
                },
            },
            extensionContext: mockExtensionContext,
        };
        injector.setContext(mockContext);
        manager = new panel_manager_1.PanelManager();
    });
    describe('init', () => {
        it('应该能够初始化 Panel 管理器', async () => {
            await manager.init(mockContext);
            // 验证没有抛出错误
            expect(true).toBe(true);
        });
        it('应该注册命令', async () => {
            const registerCommandSpy = jest.spyOn(mockContext.vscode.commands, 'registerCommand');
            await manager.init(mockContext);
            expect(registerCommandSpy).toHaveBeenCalledWith('aicoding.showPanel', expect.any(Function));
            expect(registerCommandSpy).toHaveBeenCalledWith('aicoding.closePanel', expect.any(Function));
        });
        it('应该监听面板相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('ui:panel:show', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('ui:panel:hide', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('ui:panel:message', expect.any(Function));
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 Panel 管理器', async () => {
            await manager.init(mockContext);
            await manager.createOrShow();
            const panel = manager.getCurrentPanel();
            const disposeSpy = jest.spyOn(panel, 'dispose');
            await manager.destroy();
            expect(disposeSpy).toHaveBeenCalled();
        });
    });
    describe('createOrShow', () => {
        it('应该能够创建新面板', async () => {
            await manager.init(mockContext);
            const createWebviewPanelSpy = jest.spyOn(mockContext.vscode.window, 'createWebviewPanel');
            manager.createOrShow();
            expect(createWebviewPanelSpy).toHaveBeenCalled();
        });
        it('应该在面板已存在时显示它', async () => {
            await manager.init(mockContext);
            await manager.createOrShow();
            const panel = manager.getCurrentPanel();
            const revealSpy = jest.spyOn(panel, 'reveal');
            manager.createOrShow();
            expect(revealSpy).toHaveBeenCalled();
        });
        it('应该在缺少 ExtensionContext 时抛出错误', async () => {
            const contextWithoutExtension = {
                ...mockContext,
                extensionContext: undefined,
            };
            await manager.init(contextWithoutExtension);
            expect(() => {
                manager.createOrShow();
            }).toThrow('ExtensionContext is required');
        });
    });
    describe('close', () => {
        it('应该能够关闭面板', async () => {
            await manager.init(mockContext);
            await manager.createOrShow();
            const panel = manager.getCurrentPanel();
            const disposeSpy = jest.spyOn(panel, 'dispose');
            manager.close();
            expect(disposeSpy).toHaveBeenCalled();
            expect(manager.getCurrentPanel()).toBeNull();
        });
        it('应该在面板不存在时不执行操作', async () => {
            await manager.init(mockContext);
            expect(() => {
                manager.close();
            }).not.toThrow();
        });
    });
    describe('sendMessage', () => {
        it('应该能够发送消息到面板', async () => {
            await manager.init(mockContext);
            await manager.createOrShow();
            const panel = manager.getCurrentPanel();
            const postMessageSpy = jest.spyOn(panel, 'postMessage');
            const message = { type: 'TEST_MESSAGE', data: 'test' };
            manager.sendMessage(message);
            expect(postMessageSpy).toHaveBeenCalledWith(message);
        });
        it('应该在面板不存在时不发送消息', async () => {
            await manager.init(mockContext);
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
            const createOrShowSpy = jest.spyOn(manager, 'createOrShow');
            mockContext.eventBus.emit('ui:panel:show');
            expect(createOrShowSpy).toHaveBeenCalled();
        });
        it('应该处理隐藏事件', () => {
            const closeSpy = jest.spyOn(manager, 'close');
            mockContext.eventBus.emit('ui:panel:hide');
            expect(closeSpy).toHaveBeenCalled();
        });
        it('应该处理消息事件', () => {
            const sendMessageSpy = jest.spyOn(manager, 'sendMessage');
            const message = { type: 'TEST_MESSAGE' };
            mockContext.eventBus.emit('ui:panel:message', message);
            expect(sendMessageSpy).toHaveBeenCalledWith(message);
        });
    });
    describe('getCurrentPanel', () => {
        it('应该返回当前面板', async () => {
            await manager.init(mockContext);
            await manager.createOrShow();
            const panel = manager.getCurrentPanel();
            expect(panel).toBeDefined();
        });
        it('应该在面板不存在时返回 null', async () => {
            await manager.init(mockContext);
            const panel = manager.getCurrentPanel();
            expect(panel).toBeNull();
        });
    });
});
//# sourceMappingURL=panel-manager.test.js.map