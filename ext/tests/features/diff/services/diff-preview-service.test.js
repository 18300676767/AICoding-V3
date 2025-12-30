"use strict";
/**
 * Diff 预览服务单元测试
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
const diff_preview_service_1 = require("../../../../src/features/diff/services/diff-preview-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('DiffPreviewService', () => {
    let service;
    let mockContext;
    let mockFileOperationService;
    beforeEach(() => {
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
        // Mock File Operation Service
        mockFileOperationService = {
            readFile: jest.fn().mockResolvedValue('original content'),
        };
        injector.register('file-operation-service', mockFileOperationService);
        service = new diff_preview_service_1.DiffPreviewService(mockContext);
    });
    describe('generatePreview', () => {
        it('应该能够生成 Diff 预览', async () => {
            const preview = await service.generatePreview('/path/to/file.ts', 'new content');
            expect(preview).toBeDefined();
            expect(preview.originalContent).toBe('original content');
            expect(preview.newContent).toBe('new content');
        });
        it('应该读取原始文件内容', async () => {
            await service.generatePreview('/path/to/file.ts', 'new content');
            expect(mockFileOperationService.readFile).toHaveBeenCalledWith('/path/to/file.ts');
        });
        it('应该计算差异', async () => {
            const preview = await service.generatePreview('/path/to/file.ts', 'new content');
            expect(preview.diff).toBeDefined();
            expect(preview.hasChanges).toBeDefined();
        });
        it('应该在文件不存在时使用空内容', async () => {
            mockFileOperationService.readFile.mockRejectedValue(new Error('File not found'));
            const preview = await service.generatePreview('/path/to/new-file.ts', 'new content');
            expect(preview.originalContent).toBe('');
            expect(preview.newContent).toBe('new content');
        });
        it('应该发送预览生成事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.generatePreview('/path/to/file.ts', 'new content');
            expect(eventSpy).toHaveBeenCalledWith('diff:preview:generated', expect.objectContaining({
                filePath: '/path/to/file.ts',
            }));
        });
    });
    describe('formatDiff', () => {
        it('应该能够格式化 Diff', () => {
            const diff = service.formatDiff('original', 'new');
            expect(diff).toBeDefined();
            expect(typeof diff).toBe('string');
        });
        it('应该包含添加的行', () => {
            const diff = service.formatDiff('line1\nline2', 'line1\nline2\nline3');
            expect(diff).toContain('line3');
        });
        it('应该包含删除的行', () => {
            const diff = service.formatDiff('line1\nline2\nline3', 'line1\nline2');
            expect(diff).toContain('line3');
        });
    });
});
//# sourceMappingURL=diff-preview-service.test.js.map