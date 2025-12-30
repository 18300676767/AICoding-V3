"use strict";
/**
 * Diff 预览处理器单元测试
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
const diff_preview_handler_1 = require("../../../../src/features/diff/handlers/diff-preview-handler");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('DiffPreviewHandler', () => {
    let handler;
    let mockContext;
    let mockPreviewService;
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
                    showErrorMessage: jest.fn(),
                    showWarningMessage: jest.fn(),
                    showInformationMessage: jest.fn(),
                },
            },
        };
        injector.setContext(mockContext);
        // Mock Preview Service
        mockPreviewService = {
            validateChanges: jest.fn(),
            previewDiff: jest.fn(),
        };
        injector.register('diff-preview-service', mockPreviewService);
        handler = new diff_preview_handler_1.DiffPreviewHandler(mockContext);
    });
    describe('handle', () => {
        it('应该能够处理 Diff 预览', async () => {
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            mockPreviewService.validateChanges.mockReturnValue({ valid: true, errors: [] });
            mockPreviewService.previewDiff.mockResolvedValue({
                traceId: 'trace-1',
                preview: [
                    {
                        path: '/path/to/file.ts',
                        status: 'modified',
                        diff: 'diff content',
                    },
                ],
                conflicts: [],
            });
            mockContext.eventBus.emit('diff:handler:preview', {
                changes,
                diffMode: 'git',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(mockPreviewService.previewDiff).toHaveBeenCalledWith(changes, 'git');
        });
        it('应该在验证失败时显示错误', async () => {
            const changes = [];
            mockPreviewService.validateChanges.mockReturnValue({
                valid: false,
                errors: ['变更列表不能为空'],
            });
            const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');
            mockContext.eventBus.emit('diff:handler:preview', {
                changes,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(showErrorSpy).toHaveBeenCalled();
        });
        it('应该在发现冲突时显示警告', async () => {
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            mockPreviewService.validateChanges.mockReturnValue({ valid: true, errors: [] });
            mockPreviewService.previewDiff.mockResolvedValue({
                traceId: 'trace-1',
                preview: [],
                conflicts: ['/path/to/file.ts'],
            });
            const showWarningSpy = jest.spyOn(mockContext.vscode.window, 'showWarningMessage');
            mockContext.eventBus.emit('diff:handler:preview', {
                changes,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(showWarningSpy).toHaveBeenCalled();
        });
        it('应该发送预览结果事件', async () => {
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            const previewResult = {
                traceId: 'trace-1',
                preview: [
                    {
                        path: '/path/to/file.ts',
                        status: 'modified',
                        diff: 'diff content',
                    },
                ],
                conflicts: [],
            };
            mockPreviewService.validateChanges.mockReturnValue({ valid: true, errors: [] });
            mockPreviewService.previewDiff.mockResolvedValue(previewResult);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            mockContext.eventBus.emit('diff:handler:preview', {
                changes,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(eventSpy).toHaveBeenCalledWith('diff:preview:result', previewResult);
        });
        it('应该在预览失败时显示错误', async () => {
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            mockPreviewService.validateChanges.mockReturnValue({ valid: true, errors: [] });
            mockPreviewService.previewDiff.mockRejectedValue(new Error('Preview failed'));
            const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');
            mockContext.eventBus.emit('diff:handler:preview', {
                changes,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(showErrorSpy).toHaveBeenCalled();
        });
    });
});
//# sourceMappingURL=diff-preview-handler.test.js.map