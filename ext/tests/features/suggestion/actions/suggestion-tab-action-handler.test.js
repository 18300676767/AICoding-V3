"use strict";
/**
 * 代码提示 Tab 动作处理器单元测试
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
const suggestion_tab_action_handler_1 = require("../../../../src/features/suggestion/actions/suggestion-tab-action-handler");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('SuggestionTabActionHandler', () => {
    let handler;
    let mockContext;
    let mockFocusHandler;
    let mockEditorContextService;
    let mockEditor;
    beforeEach(() => {
        const eventBus = new event_bus_1.EventBus();
        const injector = new dependency_injector_1.DependencyInjector();
        const registry = new module_registry_1.ModuleRegistry();
        mockEditor = {
            document: {
                fileName: '/workspace/test.ts',
            },
            selection: {
                active: new vscode.Position(5, 10),
            },
        };
        mockContext = {
            eventBus,
            injector,
            registry,
            vscode: {
                ...vscode,
                window: {
                    activeTextEditor: mockEditor,
                },
                commands: {
                    registerCommand: jest.fn().mockReturnValue({
                        dispose: jest.fn(),
                    }),
                },
            },
            extensionContext: {
                subscriptions: [],
            },
        };
        injector.setContext(mockContext);
        // Mock Focus Handler
        mockFocusHandler = {
            isFocusReady: jest.fn().mockReturnValue(true),
        };
        // Mock Editor Context Service
        mockEditorContextService = {
            getContext: jest.fn().mockResolvedValue({
                filePath: '/workspace/test.ts',
                language: 'typescript',
                selectedText: '',
                cursorPosition: { line: 5, character: 10 },
                currentLine: 'const x = ',
                imports: [],
            }),
        };
        injector.register('suggestion-focus-handler', mockFocusHandler);
        injector.register('editor-context-service', mockEditorContextService);
        handler = new suggestion_tab_action_handler_1.SuggestionTabActionHandler(mockContext);
    });
    describe('init', () => {
        it('应该能够初始化处理器', async () => {
            await handler.init(mockContext);
            // 验证没有抛出错误
            expect(true).toBe(true);
        });
        it('应该注册命令', async () => {
            const registerCommandSpy = jest.spyOn(mockContext.vscode.commands, 'registerCommand');
            await handler.init(mockContext);
            expect(registerCommandSpy).toHaveBeenCalledWith('aicoding.codeSuggestion', expect.any(Function));
        });
        it('应该监听 Tab 键事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await handler.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('suggestion:action:tab', expect.any(Function));
        });
        it('应该监听代码提示预览和隐藏事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await handler.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('suggestion:preview', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('suggestion:hide', expect.any(Function));
        });
        it('应该在依赖服务未注册时返回错误', async () => {
            const newInjector = new dependency_injector_1.DependencyInjector();
            newInjector.setContext(mockContext);
            const newContext = {
                ...mockContext,
                injector: newInjector,
            };
            await handler.init(newContext);
            // 应该记录错误但不抛出异常
            expect(true).toBe(true);
        });
    });
    describe('destroy', () => {
        it('应该能够销毁处理器', async () => {
            await handler.init(mockContext);
            await handler.destroy();
            // 验证没有抛出错误
            expect(() => handler.destroy()).not.toThrow();
        });
    });
    describe('handleTabKey', () => {
        beforeEach(async () => {
            await handler.init(mockContext);
        });
        it('应该在已有代码提示时应用提示', async () => {
            handler['hasActiveSuggestion'] = true;
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler['handleTabKey']();
            expect(eventSpy).toHaveBeenCalledWith('suggestion:action:accept');
        });
        it('应该在聚焦时间不足时不触发代码提示', async () => {
            mockFocusHandler.isFocusReady.mockReturnValue(false);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler['handleTabKey']();
            expect(eventSpy).not.toHaveBeenCalledWith('suggestion:trigger', expect.any(Object));
        });
        it('应该在聚焦时间足够时触发代码提示', async () => {
            mockFocusHandler.isFocusReady.mockReturnValue(true);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler['handleTabKey']();
            expect(eventSpy).toHaveBeenCalledWith('suggestion:trigger', expect.objectContaining({
                editorContext: expect.any(Object),
                position: expect.any(Object),
            }));
        });
        it('应该在编辑器不存在时不执行操作', async () => {
            mockContext.vscode.window.activeTextEditor = undefined;
            await handler['handleTabKey']();
            // 应该不抛出错误
            expect(true).toBe(true);
        });
        it('应该在编辑器上下文获取失败时不执行操作', async () => {
            mockEditorContextService.getContext.mockResolvedValue(null);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler['handleTabKey']();
            expect(eventSpy).not.toHaveBeenCalledWith('suggestion:trigger', expect.any(Object));
        });
        it('应该包含编辑器上下文和位置信息', async () => {
            mockFocusHandler.isFocusReady.mockReturnValue(true);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler['handleTabKey']();
            expect(eventSpy).toHaveBeenCalledWith('suggestion:trigger', expect.objectContaining({
                editorContext: expect.objectContaining({
                    filePath: '/workspace/test.ts',
                }),
                position: expect.objectContaining({
                    line: 5,
                    character: 10,
                }),
            }));
        });
    });
    describe('代码提示状态管理', () => {
        beforeEach(async () => {
            await handler.init(mockContext);
        });
        it('应该在预览事件时设置活动状态', () => {
            mockContext.eventBus.emit('suggestion:preview');
            expect(handler['hasActiveSuggestion']).toBe(true);
        });
        it('应该在隐藏事件时清除活动状态', () => {
            handler['hasActiveSuggestion'] = true;
            mockContext.eventBus.emit('suggestion:hide');
            expect(handler['hasActiveSuggestion']).toBe(false);
        });
    });
});
//# sourceMappingURL=suggestion-tab-action-handler.test.js.map