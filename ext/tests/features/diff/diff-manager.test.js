"use strict";
/**
 * Diff 管理器单元测试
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
const diff_manager_1 = require("../../../../src/features/diff/diff-manager");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('DiffManager', () => {
    let manager;
    let mockContext;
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
        manager = new diff_manager_1.DiffManager();
    });
    describe('init', () => {
        it('应该能够初始化 Diff 管理器', async () => {
            await manager.init(mockContext);
            const previewService = manager.getPreviewService();
            expect(previewService).toBeDefined();
            const applyService = manager.getApplyService();
            expect(applyService).toBeDefined();
        });
        it('应该注册服务到依赖注入容器', async () => {
            await manager.init(mockContext);
            expect(mockContext.injector.has('diff-preview-service')).toBe(true);
            expect(mockContext.injector.has('diff-apply-service')).toBe(true);
        });
        it('应该监听 Diff 相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('diff:preview', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('diff:apply', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('diff:rollback', expect.any(Function));
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 Diff 管理器', async () => {
            await manager.init(mockContext);
            await manager.destroy();
            // 验证没有抛出错误
            expect(() => manager.destroy()).not.toThrow();
        });
    });
    describe('事件处理', () => {
        beforeEach(async () => {
            await manager.init(mockContext);
        });
        it('应该处理 Diff 预览事件', async () => {
            const previewHandler = manager.getPreviewHandler();
            const handleSpy = jest.spyOn(previewHandler, 'handle');
            mockContext.eventBus.emit('diff:preview', {
                filePath: '/path/to/file.ts',
                diff: 'diff content',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(handleSpy).toHaveBeenCalled();
        });
        it('应该处理 Diff 应用事件', async () => {
            const applyHandler = manager.getApplyHandler();
            const handleSpy = jest.spyOn(applyHandler, 'handle');
            mockContext.eventBus.emit('diff:apply', {
                filePath: '/path/to/file.ts',
                diff: 'diff content',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(handleSpy).toHaveBeenCalled();
        });
        it('应该处理 Diff 回滚事件', async () => {
            const rollbackHandler = manager.getRollbackHandler();
            const handleSpy = jest.spyOn(rollbackHandler, 'handle');
            mockContext.eventBus.emit('diff:rollback', {
                snapshotId: 'snapshot-1',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(handleSpy).toHaveBeenCalled();
        });
    });
    describe('getPreviewService', () => {
        it('应该返回 Diff 预览服务', async () => {
            await manager.init(mockContext);
            const previewService = manager.getPreviewService();
            expect(previewService).toBeDefined();
        });
    });
    describe('getApplyService', () => {
        it('应该返回 Diff 应用服务', async () => {
            await manager.init(mockContext);
            const applyService = manager.getApplyService();
            expect(applyService).toBeDefined();
        });
    });
});
//# sourceMappingURL=diff-manager.test.js.map