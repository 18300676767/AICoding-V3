"use strict";
/**
 * Workspace 快照服务单元测试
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
const workspace_snapshot_service_1 = require("../../../../src/features/workspace/services/workspace-snapshot-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('WorkspaceSnapshotService', () => {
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
            generateProjectSnapshot: jest.fn(),
        };
        injector.register('local-service-client', mockLocalServiceClient);
        service = new workspace_snapshot_service_1.WorkspaceSnapshotService(mockContext);
    });
    describe('generateSnapshot', () => {
        it('应该能够生成项目快照', async () => {
            mockLocalServiceClient.generateProjectSnapshot.mockResolvedValue({
                snapshot: {
                    id: 'snapshot-1',
                    generatedAt: new Date().toISOString(),
                    summaryText: 'Snapshot summary',
                },
                savedTo: '/path/to/snapshot.json',
            });
            const snapshot = await service.generateSnapshot({
                save: true,
            });
            expect(snapshot).toBeDefined();
            expect(snapshot.id).toBe('snapshot-1');
        });
        it('应该使用工作区根目录', async () => {
            mockLocalServiceClient.generateProjectSnapshot.mockResolvedValue({
                snapshot: {
                    id: 'snapshot-1',
                    generatedAt: new Date().toISOString(),
                    summaryText: 'Snapshot summary',
                },
            });
            await service.generateSnapshot({
                save: false,
                workspaceRoot: '/custom/workspace',
            });
            expect(mockLocalServiceClient.generateProjectSnapshot).toHaveBeenCalledWith(expect.objectContaining({
                workspaceRoot: '/custom/workspace',
            }));
        });
        it('应该发送快照生成事件', async () => {
            mockLocalServiceClient.generateProjectSnapshot.mockResolvedValue({
                snapshot: {
                    id: 'snapshot-1',
                    generatedAt: new Date().toISOString(),
                    summaryText: 'Snapshot summary',
                },
            });
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.generateSnapshot({
                save: false,
            });
            expect(eventSpy).toHaveBeenCalledWith('workspace:snapshot:generated', expect.objectContaining({
                snapshotId: 'snapshot-1',
            }));
        });
        it('应该在生成失败时发送错误事件', async () => {
            mockLocalServiceClient.generateProjectSnapshot.mockRejectedValue(new Error('Snapshot generation failed'));
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await expect(service.generateSnapshot({ save: false })).rejects.toThrow();
            expect(eventSpy).toHaveBeenCalledWith('workspace:snapshot:error', expect.objectContaining({
                error: expect.any(String),
            }));
        });
    });
    describe('getSnapshot', () => {
        it('应该能够获取快照', async () => {
            // 先生成快照
            mockLocalServiceClient.generateProjectSnapshot.mockResolvedValue({
                snapshot: {
                    id: 'snapshot-1',
                    generatedAt: new Date().toISOString(),
                    summaryText: 'Snapshot summary',
                },
            });
            await service.generateSnapshot({ save: false });
            // 获取快照
            const snapshot = service.getSnapshot('snapshot-1');
            expect(snapshot).toBeDefined();
        });
        it('应该在快照不存在时返回 undefined', () => {
            const snapshot = service.getSnapshot('non-existent-snapshot');
            expect(snapshot).toBeUndefined();
        });
    });
});
//# sourceMappingURL=workspace-snapshot-service.test.js.map