"use strict";
/**
 * Workspace 管理器单元测试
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
const workspace_manager_1 = require("../../../../src/features/workspace/workspace-manager");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('WorkspaceManager', () => {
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
        manager = new workspace_manager_1.WorkspaceManager();
    });
    describe('init', () => {
        it('应该能够初始化 Workspace 管理器', async () => {
            await manager.init(mockContext);
            const snapshotService = manager.getSnapshotService();
            expect(snapshotService).toBeDefined();
            const envService = manager.getEnvService();
            expect(envService).toBeDefined();
        });
        it('应该注册服务到依赖注入容器', async () => {
            await manager.init(mockContext);
            expect(mockContext.injector.has('workspace-snapshot-service')).toBe(true);
            expect(mockContext.injector.has('workspace-env-service')).toBe(true);
        });
        it('应该监听 Workspace 相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('workspace:snapshot', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('workspace:env', expect.any(Function));
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 Workspace 管理器', async () => {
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
        it('应该处理快照生成事件', async () => {
            const snapshotService = manager.getSnapshotService();
            const generateSpy = jest.spyOn(snapshotService, 'generateSnapshot').mockResolvedValue({
                id: 'snapshot-1',
                timestamp: Date.now(),
                summary: 'Snapshot summary',
            });
            mockContext.eventBus.emit('workspace:snapshot', {
                save: true,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(generateSpy).toHaveBeenCalled();
        });
        it('应该处理环境信息获取事件', async () => {
            const envService = manager.getEnvService();
            const getEnvSpy = jest.spyOn(envService, 'getEnvInfo').mockResolvedValue({
                os: 'Windows',
                nodeVersion: 'v18.0.0',
            });
            mockContext.eventBus.emit('workspace:env', {});
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(getEnvSpy).toHaveBeenCalled();
        });
    });
    describe('getSnapshotService', () => {
        it('应该返回 Workspace 快照服务', async () => {
            await manager.init(mockContext);
            const snapshotService = manager.getSnapshotService();
            expect(snapshotService).toBeDefined();
        });
    });
    describe('getEnvService', () => {
        it('应该返回 Workspace 环境服务', async () => {
            await manager.init(mockContext);
            const envService = manager.getEnvService();
            expect(envService).toBeDefined();
        });
    });
});
//# sourceMappingURL=workspace-manager.test.js.map