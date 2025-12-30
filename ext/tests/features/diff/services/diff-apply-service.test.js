"use strict";
/**
 * Diff 应用服务单元测试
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
const diff_apply_service_1 = require("../../../../src/features/diff/services/diff-apply-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('DiffApplyService', () => {
    let service;
    let mockContext;
    let mockLocalServiceClient;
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
                workspace: {
                    workspaceFolders: [{
                            uri: { fsPath: '/workspace' },
                        }],
                },
            },
        };
        injector.setContext(mockContext);
        // Mock Local Service Client
        mockLocalServiceClient = {
            applyDiff: jest.fn(),
        };
        injector.register('local-service-client', mockLocalServiceClient);
        service = new diff_apply_service_1.DiffApplyService(mockContext);
    });
    describe('applyDiff', () => {
        it('应该能够应用 Diff', async () => {
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            mockLocalServiceClient.applyDiff.mockResolvedValue({
                traceId: 'trace-1',
                applied: [
                    {
                        path: '/path/to/file.ts',
                        status: 'modified',
                        fullPath: '/workspace/path/to/file.ts',
                    },
                ],
                snapshotId: 'snapshot-1',
                conflicts: [],
                warnings: [],
            });
            const result = await service.applyDiff(changes);
            expect(result.traceId).toBe('trace-1');
            expect(result.applied).toHaveLength(1);
            expect(result.snapshotId).toBe('snapshot-1');
        });
        it('应该使用工作区根目录', async () => {
            const changes = [
                {
                    op: 'create',
                    path: '/path/to/new-file.ts',
                    content: 'content',
                },
            ];
            mockLocalServiceClient.applyDiff.mockResolvedValue({
                traceId: 'trace-1',
                applied: [],
                conflicts: [],
                warnings: [],
            });
            await service.applyDiff(changes, {
                workspaceRoot: '/custom/workspace',
            });
            expect(mockLocalServiceClient.applyDiff).toHaveBeenCalled();
        });
        it('应该在 Local Service 不可用时抛出错误', async () => {
            const newInjector = new dependency_injector_1.DependencyInjector();
            newInjector.setContext(mockContext);
            // 不注册 Local Service Client
            const newContext = {
                ...mockContext,
                injector: newInjector,
            };
            const newService = new diff_apply_service_1.DiffApplyService(newContext);
            const changes = [
                {
                    op: 'modify',
                    path: '/path/to/file.ts',
                    content: 'new content',
                },
            ];
            await expect(newService.applyDiff(changes)).rejects.toThrow('Local Service client not available');
        });
    });
    describe('validateApplyResult', () => {
        it('应该验证成功的应用结果', () => {
            const result = {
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
            const validation = service.validateApplyResult(result);
            expect(validation.success).toBe(true);
            expect(validation.errors).toHaveLength(0);
        });
        it('应该检测冲突', () => {
            const result = {
                traceId: 'trace-1',
                applied: [],
                conflicts: ['/path/to/file.ts'],
                warnings: [],
            };
            const validation = service.validateApplyResult(result);
            expect(validation.success).toBe(false);
            expect(validation.errors.length).toBeGreaterThan(0);
        });
        it('应该检测警告', () => {
            const result = {
                traceId: 'trace-1',
                applied: [],
                conflicts: [],
                warnings: ['Warning message'],
            };
            const validation = service.validateApplyResult(result);
            expect(validation.warnings).toContain('Warning message');
        });
        it('应该在没有任何应用时发出警告', () => {
            const result = {
                traceId: 'trace-1',
                applied: [],
                conflicts: [],
                warnings: [],
            };
            const validation = service.validateApplyResult(result);
            expect(validation.warnings.length).toBeGreaterThan(0);
        });
    });
});
//# sourceMappingURL=diff-apply-service.test.js.map