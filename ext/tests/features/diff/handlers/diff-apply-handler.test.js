"use strict";
/**
 * Diff 应用处理器单元测试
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
const diff_apply_handler_1 = require("../../../../src/features/diff/handlers/diff-apply-handler");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('DiffApplyHandler', () => {
    let handler;
    let mockContext;
    let mockApplyService;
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
                commands: {
                    executeCommand: jest.fn(),
                },
                workspace: {
                    workspaceFolders: [{
                            uri: { fsPath: '/workspace' },
                        }],
                },
            },
        };
        injector.setContext(mockContext);
        // Mock Apply Service
        mockApplyService = {
            applyDiff: jest.fn(),
            validateApplyResult: jest.fn(),
        };
        injector.register('diff-apply-service', mockApplyService);
        handler = new diff_apply_handler_1.DiffApplyHandler(mockContext);
    });
    describe('handle', () => {
        it('应该能够处理 Diff 应用', async () => {
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            const applyResult = {
                traceId: 'trace-1',
                applied: [
                    {
                        path: '/path/to/file.ts',
                        status: 'modified',
                    },
                ],
                conflicts: [],
                warnings: [],
            };
            mockApplyService.applyDiff.mockResolvedValue(applyResult);
            mockApplyService.validateApplyResult.mockReturnValue({
                success: true,
                errors: [],
                warnings: [],
            });
            mockContext.eventBus.emit('diff:handler:apply', {
                changes,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(mockApplyService.applyDiff).toHaveBeenCalled();
        });
        it('应该在应用失败时显示错误', async () => {
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            const applyResult = {
                traceId: 'trace-1',
                applied: [],
                conflicts: ['/path/to/file.ts'],
                warnings: [],
            };
            mockApplyService.applyDiff.mockResolvedValue(applyResult);
            mockApplyService.validateApplyResult.mockReturnValue({
                success: false,
                errors: ['存在冲突'],
                warnings: [],
            });
            const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');
            mockContext.eventBus.emit('diff:handler:apply', {
                changes,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(showErrorSpy).toHaveBeenCalled();
        });
        it('应该在应用成功时显示信息', async () => {
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            const applyResult = {
                traceId: 'trace-1',
                applied: [
                    {
                        path: '/path/to/file.ts',
                        status: 'modified',
                    },
                ],
                snapshotId: 'snapshot-1',
                conflicts: [],
                warnings: [],
            };
            mockApplyService.applyDiff.mockResolvedValue(applyResult);
            mockApplyService.validateApplyResult.mockReturnValue({
                success: true,
                errors: [],
                warnings: [],
            });
            const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');
            mockContext.eventBus.emit('diff:handler:apply', {
                changes,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(showInfoSpy).toHaveBeenCalled();
        });
        it('应该发送应用结果事件', async () => {
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            const applyResult = {
                traceId: 'trace-1',
                applied: [
                    {
                        path: '/path/to/file.ts',
                        status: 'modified',
                    },
                ],
                conflicts: [],
                warnings: [],
            };
            mockApplyService.applyDiff.mockResolvedValue(applyResult);
            mockApplyService.validateApplyResult.mockReturnValue({
                success: true,
                errors: [],
                warnings: [],
            });
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            mockContext.eventBus.emit('diff:handler:apply', {
                changes,
                chatSectionId: 'chat-1',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(eventSpy).toHaveBeenCalledWith('diff:apply:result', expect.objectContaining({
                result: applyResult,
                chatSectionId: 'chat-1',
            }));
        });
        it('应该刷新文件资源管理器', async () => {
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            const applyResult = {
                traceId: 'trace-1',
                applied: [
                    {
                        path: '/path/to/file.ts',
                        status: 'modified',
                    },
                ],
                conflicts: [],
                warnings: [],
            };
            mockApplyService.applyDiff.mockResolvedValue(applyResult);
            mockApplyService.validateApplyResult.mockReturnValue({
                success: true,
                errors: [],
                warnings: [],
            });
            const executeCommandSpy = jest.spyOn(mockContext.vscode.commands, 'executeCommand');
            mockContext.eventBus.emit('diff:handler:apply', {
                changes,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(executeCommandSpy).toHaveBeenCalledWith('workbench.files.action.refreshFilesExplorer');
        });
    });
});
//# sourceMappingURL=diff-apply-handler.test.js.map