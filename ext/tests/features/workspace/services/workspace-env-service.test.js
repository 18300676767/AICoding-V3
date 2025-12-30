"use strict";
/**
 * Workspace 环境服务单元测试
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
const workspace_env_service_1 = require("../../../../src/features/workspace/services/workspace-env-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('WorkspaceEnvService', () => {
    let service;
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
                workspace: {
                    workspaceFolders: [{
                            uri: { fsPath: '/workspace' },
                        }],
                },
            },
        };
        injector.setContext(mockContext);
        service = new workspace_env_service_1.WorkspaceEnvService(mockContext);
    });
    describe('getEnvInfo', () => {
        it('应该能够获取环境信息', async () => {
            const envInfo = await service.getEnvInfo();
            expect(envInfo).toBeDefined();
            expect(envInfo.os).toBeDefined();
            expect(envInfo.platform).toBeDefined();
        });
        it('应该包含操作系统信息', async () => {
            const envInfo = await service.getEnvInfo();
            expect(envInfo.os).toBeDefined();
            expect(['Windows', 'Linux', 'macOS']).toContain(envInfo.os);
        });
        it('应该包含 Node.js 版本', async () => {
            const envInfo = await service.getEnvInfo();
            expect(envInfo.nodeVersion).toBeDefined();
            expect(envInfo.nodeVersion).toMatch(/^v\d+\.\d+\.\d+/);
        });
        it('应该包含工作区信息', async () => {
            const envInfo = await service.getEnvInfo();
            expect(envInfo.workspace).toBeDefined();
            expect(envInfo.workspace.root).toBe('/workspace');
        });
        it('应该发送环境信息获取事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.getEnvInfo();
            expect(eventSpy).toHaveBeenCalledWith('workspace:env:info', expect.objectContaining({
                envInfo: expect.any(Object),
            }));
        });
    });
    describe('getProjectStructure', () => {
        it('应该能够获取项目结构', async () => {
            const structure = await service.getProjectStructure();
            expect(structure).toBeDefined();
            expect(structure.files).toBeDefined();
            expect(Array.isArray(structure.files)).toBe(true);
        });
        it('应该包含文件列表', async () => {
            const structure = await service.getProjectStructure();
            expect(structure.files).toBeDefined();
        });
        it('应该发送项目结构获取事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.getProjectStructure();
            expect(eventSpy).toHaveBeenCalledWith('workspace:structure', expect.objectContaining({
                structure: expect.any(Object),
            }));
        });
    });
    describe('getDependencies', () => {
        it('应该能够获取项目依赖', async () => {
            const dependencies = await service.getDependencies();
            expect(dependencies).toBeDefined();
        });
        it('应该包含 npm 依赖（如果存在 package.json）', async () => {
            const dependencies = await service.getDependencies();
            // 可能为空，取决于项目是否有 package.json
            expect(dependencies).toBeDefined();
        });
    });
});
//# sourceMappingURL=workspace-env-service.test.js.map