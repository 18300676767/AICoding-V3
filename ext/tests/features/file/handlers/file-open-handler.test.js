"use strict";
/**
 * File 打开处理器单元测试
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
const file_open_handler_1 = require("../../../../src/features/file/handlers/file-open-handler");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('FileOpenHandler', () => {
    let handler;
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
                    showTextDocument: jest.fn().mockResolvedValue({}),
                },
                Uri: {
                    file: jest.fn((path) => ({ fsPath: path })),
                },
            },
        };
        injector.setContext(mockContext);
        handler = new file_open_handler_1.FileOpenHandler(mockContext);
    });
    describe('handle', () => {
        it('应该能够打开文件', async () => {
            const showTextDocumentSpy = jest.spyOn(mockContext.vscode.window, 'showTextDocument');
            await handler.handle({
                path: '/path/to/file.ts',
            });
            expect(showTextDocumentSpy).toHaveBeenCalled();
        });
        it('应该发送文件打开事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler.handle({
                path: '/path/to/file.ts',
            });
            expect(eventSpy).toHaveBeenCalledWith('file:opened', expect.objectContaining({
                path: '/path/to/file.ts',
            }));
        });
        it('应该在打开失败时发送错误事件', async () => {
            mockContext.vscode.window.showTextDocument.mockRejectedValue(new Error('Failed to open file'));
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler.handle({
                path: '/path/to/file.ts',
            });
            expect(eventSpy).toHaveBeenCalledWith('file:open:error', expect.objectContaining({
                path: '/path/to/file.ts',
            }));
        });
        it('应该支持指定行号', async () => {
            const showTextDocumentSpy = jest.spyOn(mockContext.vscode.window, 'showTextDocument');
            await handler.handle({
                path: '/path/to/file.ts',
                line: 10,
            });
            expect(showTextDocumentSpy).toHaveBeenCalled();
        });
        it('应该支持指定列号', async () => {
            const showTextDocumentSpy = jest.spyOn(mockContext.vscode.window, 'showTextDocument');
            await handler.handle({
                path: '/path/to/file.ts',
                line: 10,
                column: 5,
            });
            expect(showTextDocumentSpy).toHaveBeenCalled();
        });
    });
});
//# sourceMappingURL=file-open-handler.test.js.map