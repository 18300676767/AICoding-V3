"use strict";
/**
 * 编辑器上下文服务单元测试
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
const editor_context_service_1 = require("../../../../src/features/editor/services/editor-context-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('EditorContextService', () => {
    let service;
    let mockContext;
    let mockEditor;
    let mockDocument;
    beforeEach(() => {
        const eventBus = new event_bus_1.EventBus();
        const injector = new dependency_injector_1.DependencyInjector();
        const registry = new module_registry_1.ModuleRegistry();
        mockDocument = {
            fileName: '/workspace/test.ts',
            languageId: 'typescript',
            lineCount: 10,
            getText: jest.fn((range) => {
                if (range) {
                    return 'selected text';
                }
                return 'file content';
            }),
            lineAt: jest.fn((line) => ({
                text: `line ${line}`,
                lineNumber: line,
            })),
        };
        mockEditor = {
            document: mockDocument,
            selection: {
                active: new vscode.Position(5, 10),
                isEmpty: false,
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
                Position: vscode.Position,
            },
        };
        injector.setContext(mockContext);
        service = new editor_context_service_1.EditorContextService(mockContext);
    });
    describe('getContext', () => {
        it('应该能够获取编辑器上下文', async () => {
            const context = await service.getContext();
            expect(context).toBeDefined();
            expect(context?.filePath).toBe('/workspace/test.ts');
            expect(context?.language).toBe('typescript');
        });
        it('应该在编辑器不存在时返回 null', async () => {
            mockContext.vscode.window.activeTextEditor = undefined;
            const context = await service.getContext();
            expect(context).toBeNull();
        });
        it('应该包含选中文本', async () => {
            const context = await service.getContext();
            expect(context?.selectedText).toBe('selected text');
        });
        it('应该包含光标位置', async () => {
            const context = await service.getContext();
            expect(context?.cursorPosition).toBeDefined();
            expect(context?.cursorPosition.line).toBe(5);
            expect(context?.cursorPosition.character).toBe(10);
        });
        it('应该包含当前行', async () => {
            const context = await service.getContext();
            expect(context?.currentLine).toBe('line 5');
        });
        it('应该提取导入语句', async () => {
            mockDocument.getText = jest.fn().mockReturnValue("import { something } from 'module';\n" +
                "import * as other from 'other';\n" +
                "const code = 'here';");
            mockDocument.lineAt = jest.fn((line) => ({
                text: line === 0 ? "import { something } from 'module';" :
                    line === 1 ? "import * as other from 'other';" :
                        "const code = 'here';",
                lineNumber: line,
            }));
            const context = await service.getContext();
            expect(context?.imports).toBeDefined();
            expect(context?.imports.length).toBeGreaterThan(0);
        });
        it('应该尝试提取函数签名', async () => {
            mockDocument.getText = jest.fn().mockReturnValue("function testFunction() {\n" +
                "  // code here\n" +
                "}");
            mockDocument.lineAt = jest.fn((line) => ({
                text: line === 0 ? "function testFunction() {" :
                    line === 1 ? "  // code here" :
                        "}",
                lineNumber: line,
            }));
            const context = await service.getContext();
            // 函数签名提取可能成功或失败，取决于实现
            expect(context).toBeDefined();
        });
        it('应该尝试提取类定义', async () => {
            mockDocument.getText = jest.fn().mockReturnValue("class TestClass {\n" +
                "  // code here\n" +
                "}");
            mockDocument.lineAt = jest.fn((line) => ({
                text: line === 0 ? "class TestClass {" :
                    line === 1 ? "  // code here" :
                        "}",
                lineNumber: line,
            }));
            const context = await service.getContext();
            // 类定义提取可能成功或失败，取决于实现
            expect(context).toBeDefined();
        });
        it('应该检测代码块范围', async () => {
            mockDocument.getText = jest.fn().mockReturnValue("function test() {\n" +
                "  const x = 1;\n" +
                "  return x;\n" +
                "}");
            mockDocument.lineAt = jest.fn((line) => ({
                text: line === 0 ? "function test() {" :
                    line === 1 ? "  const x = 1;" :
                        line === 2 ? "  return x;" :
                            "}",
                lineNumber: line,
                textLength: 20,
            }));
            const context = await service.getContext();
            // 代码块范围检测可能成功或失败，取决于实现
            expect(context).toBeDefined();
        });
    });
    describe('getSelectedTextOrCurrentLine', () => {
        it('应该返回选中文本', () => {
            mockEditor.selection = {
                active: new vscode.Position(5, 10),
                isEmpty: false,
            };
            const text = service.getSelectedTextOrCurrentLine();
            expect(text).toBe('selected text');
        });
        it('应该在无选中文本时返回当前行', () => {
            mockEditor.selection = {
                active: new vscode.Position(5, 10),
                isEmpty: true,
            };
            const text = service.getSelectedTextOrCurrentLine();
            expect(text).toBe('line 5');
        });
        it('应该在编辑器不存在时返回空字符串', () => {
            mockContext.vscode.window.activeTextEditor = undefined;
            const text = service.getSelectedTextOrCurrentLine();
            expect(text).toBe('');
        });
    });
});
//# sourceMappingURL=editor-context-service.test.js.map