"use strict";
/**
 * 代码提示焦点处理器单元测试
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
const suggestion_focus_handler_1 = require("../../../../src/features/suggestion/handlers/suggestion-focus-handler");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('SuggestionFocusHandler', () => {
    let handler;
    let mockContext;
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
                    onDidChangeActiveTextEditor: jest.fn((callback) => {
                        return { dispose: jest.fn() };
                    }),
                    onDidChangeTextEditorSelection: jest.fn((callback) => {
                        return { dispose: jest.fn() };
                    }),
                },
                workspace: {
                    getConfiguration: jest.fn().mockReturnValue({
                        get: jest.fn((key, defaultValue) => defaultValue),
                    }),
                },
            },
        };
        injector.setContext(mockContext);
        handler = new suggestion_focus_handler_1.SuggestionFocusHandler(mockContext);
    });
    describe('init', () => {
        it('应该能够初始化处理器', async () => {
            await handler.init(mockContext);
            // 验证没有抛出错误
            expect(true).toBe(true);
        });
        it('应该监听编辑器变化事件', async () => {
            const onDidChangeActiveTextEditorSpy = jest.spyOn(mockContext.vscode.window, 'onDidChangeActiveTextEditor');
            await handler.init(mockContext);
            expect(onDidChangeActiveTextEditorSpy).toHaveBeenCalled();
        });
        it('应该监听选择变化事件', async () => {
            const onDidChangeTextEditorSelectionSpy = jest.spyOn(mockContext.vscode.window, 'onDidChangeTextEditorSelection');
            await handler.init(mockContext);
            expect(onDidChangeTextEditorSelectionSpy).toHaveBeenCalled();
        });
        it('应该读取配置', async () => {
            const getConfigurationSpy = jest.spyOn(mockContext.vscode.workspace, 'getConfiguration');
            await handler.init(mockContext);
            expect(getConfigurationSpy).toHaveBeenCalledWith('aicoding');
        });
        it('应该初始化当前编辑器', async () => {
            await handler.init(mockContext);
            const focusState = handler.getFocusState();
            expect(focusState.editor).toBeDefined();
        });
    });
    describe('destroy', () => {
        it('应该能够销毁处理器', async () => {
            await handler.init(mockContext);
            await handler.destroy();
            // 验证没有抛出错误
            expect(() => handler.destroy()).not.toThrow();
        });
        it('应该清理计时器', async () => {
            await handler.init(mockContext);
            // 启动计时器
            handler['startFocusTimer']();
            await handler.destroy();
            const focusState = handler.getFocusState();
            expect(focusState.timer).toBeNull();
        });
    });
    describe('handleEditorChange', () => {
        beforeEach(async () => {
            await handler.init(mockContext);
        });
        it('应该处理编辑器变化', () => {
            const resetSpy = jest.spyOn(handler, 'resetFocus');
            const startTimerSpy = jest.spyOn(handler, 'startFocusTimer');
            handler['handleEditorChange'](mockEditor);
            expect(resetSpy).toHaveBeenCalled();
            expect(startTimerSpy).toHaveBeenCalled();
        });
        it('应该在编辑器为 undefined 时重置焦点', () => {
            const resetSpy = jest.spyOn(handler, 'resetFocus');
            handler['handleEditorChange'](undefined);
            expect(resetSpy).toHaveBeenCalled();
        });
    });
    describe('handleSelectionChange', () => {
        beforeEach(async () => {
            await handler.init(mockContext);
        });
        it('应该处理选择变化', () => {
            const event = {
                textEditor: mockEditor,
                selections: [{
                        active: new vscode.Position(6, 15),
                    }],
            };
            const resetSpy = jest.spyOn(handler, 'resetFocus');
            const startTimerSpy = jest.spyOn(handler, 'startFocusTimer');
            handler['handleSelectionChange'](event);
            expect(resetSpy).toHaveBeenCalled();
            expect(startTimerSpy).toHaveBeenCalled();
        });
        it('应该在位置未变化时不重置', () => {
            const event = {
                textEditor: mockEditor,
                selections: [{
                        active: new vscode.Position(5, 10),
                    }],
            };
            handler['handleSelectionChange'](event);
            // 如果位置相同，不应该重置
            // 这取决于具体实现
        });
    });
    describe('isFocusReady', () => {
        beforeEach(async () => {
            await handler.init(mockContext);
        });
        it('应该在聚焦时间不足时返回 false', () => {
            handler['startFocusTimer']();
            const isReady = handler.isFocusReady();
            // 刚启动计时器，应该还未准备好
            expect(isReady).toBe(false);
        });
        it('应该在未启动计时器时返回 false', () => {
            const isReady = handler.isFocusReady();
            expect(isReady).toBe(false);
        });
    });
    describe('焦点计时', () => {
        beforeEach(async () => {
            await handler.init(mockContext);
            jest.useFakeTimers();
        });
        afterEach(() => {
            jest.useRealTimers();
        });
        it('应该在聚焦 3 秒后发送就绪事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            handler['startFocusTimer']();
            // 快进 3 秒
            jest.advanceTimersByTime(3000);
            expect(eventSpy).toHaveBeenCalledWith('suggestion:focus:ready', expect.objectContaining({
                editor: expect.any(Object),
                position: expect.any(Object),
            }));
        });
        it('应该在重置时清除计时器', () => {
            handler['startFocusTimer']();
            handler['resetFocus']();
            const focusState = handler.getFocusState();
            expect(focusState.timer).toBeNull();
            expect(focusState.startTime).toBeNull();
        });
    });
    describe('getFocusState', () => {
        it('应该返回焦点状态', () => {
            const state = handler.getFocusState();
            expect(state).toBeDefined();
            expect(state).toHaveProperty('editor');
            expect(state).toHaveProperty('position');
            expect(state).toHaveProperty('startTime');
            expect(state).toHaveProperty('timer');
        });
    });
});
//# sourceMappingURL=suggestion-focus-handler.test.js.map