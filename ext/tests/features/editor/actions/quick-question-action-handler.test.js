"use strict";
/**
 * 快速问答动作处理器单元测试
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
const quick_question_action_handler_1 = require("../../../../src/features/editor/actions/quick-question-action-handler");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('QuickQuestionActionHandler', () => {
    let handler;
    let mockContext;
    let mockEditorContextService;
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
                    activeTextEditor: {
                        document: {
                            fileName: '/workspace/test.ts',
                        },
                    },
                    showInputBox: jest.fn(),
                    showWarningMessage: jest.fn(),
                    showInformationMessage: jest.fn(),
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
        // Mock Editor Context Service
        mockEditorContextService = {
            getContext: jest.fn().mockResolvedValue({
                filePath: '/workspace/test.ts',
                language: 'typescript',
                selectedText: 'selected code',
                cursorPosition: { line: 5, character: 10 },
                currentLine: 'const x = 1;',
                imports: [],
            }),
        };
        injector.register('editor-context-service', mockEditorContextService);
        handler = new quick_question_action_handler_1.QuickQuestionActionHandler(mockContext);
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
            expect(registerCommandSpy).toHaveBeenCalledWith('aicoding.quickQuestion', expect.any(Function));
        });
        it('应该监听快速问答事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await handler.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('editor:action:quick-question', expect.any(Function));
        });
        it('应该在服务未注册时创建新实例', async () => {
            const newInjector = new dependency_injector_1.DependencyInjector();
            newInjector.setContext(mockContext);
            const newContext = {
                ...mockContext,
                injector: newInjector,
            };
            await handler.init(newContext);
            expect(newInjector.has('editor-context-service')).toBe(true);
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
    describe('handleQuickQuestion', () => {
        beforeEach(async () => {
            await handler.init(mockContext);
        });
        it('应该处理快速问答', async () => {
            mockContext.vscode.window.showInputBox.mockResolvedValue('How to optimize this?');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler['handleQuickQuestion']();
            expect(mockEditorContextService.getContext).toHaveBeenCalled();
            expect(eventSpy).toHaveBeenCalledWith('chat:action:quick-question', expect.objectContaining({
                question: 'How to optimize this?',
            }));
        });
        it('应该在编辑器不存在时显示警告', async () => {
            mockEditorContextService.getContext.mockResolvedValue(null);
            const showWarningSpy = jest.spyOn(mockContext.vscode.window, 'showWarningMessage');
            await handler['handleQuickQuestion']();
            expect(showWarningSpy).toHaveBeenCalledWith('请先打开一个文件');
        });
        it('应该在用户取消输入时不发送事件', async () => {
            mockContext.vscode.window.showInputBox.mockResolvedValue(undefined);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler['handleQuickQuestion']();
            expect(eventSpy).not.toHaveBeenCalledWith('chat:action:quick-question', expect.any(Object));
        });
        it('应该显示信息提示', async () => {
            mockContext.vscode.window.showInputBox.mockResolvedValue('Test question');
            const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');
            await handler['handleQuickQuestion']();
            expect(showInfoSpy).toHaveBeenCalled();
        });
        it('应该包含编辑器上下文', async () => {
            mockContext.vscode.window.showInputBox.mockResolvedValue('Test question');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler['handleQuickQuestion']();
            expect(eventSpy).toHaveBeenCalledWith('chat:action:quick-question', expect.objectContaining({
                context: expect.objectContaining({
                    filePath: '/workspace/test.ts',
                }),
            }));
        });
    });
});
//# sourceMappingURL=quick-question-action-handler.test.js.map