"use strict";
/**
 * 工具执行器单元测试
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
const tool_executor_1 = require("../../../../src/features/tool/services/tool-executor");
const tool_registry_1 = require("../../../../src/features/tool/services/tool-registry");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('ToolExecutor', () => {
    let executor;
    let mockContext;
    let mockLocalServiceClient;
    let mockRemoteServiceClient;
    let mockToolRegistry;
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
        // Mock Local Service Client
        mockLocalServiceClient = {
            executeTool: jest.fn(),
        };
        // Mock Remote Service Client
        mockRemoteServiceClient = {
            executeTool: jest.fn(),
        };
        // Mock Tool Registry
        mockToolRegistry = {
            get: jest.fn(),
        };
        injector.register('local-service-client', mockLocalServiceClient);
        injector.register('remote-service-client', mockRemoteServiceClient);
        injector.register('tool-registry', mockToolRegistry);
        executor = new tool_executor_1.ToolExecutor(mockContext);
    });
    describe('execute', () => {
        it('应该能够执行本地工具', async () => {
            const tool = {
                name: 'test-tool',
                description: 'Test tool',
                category: tool_registry_1.ToolCategory.FILE,
                architecture: tool_registry_1.ToolArchitecture.LOCAL,
                parameters: {},
                handler: jest.fn().mockResolvedValue({ result: 'success' }),
            };
            mockToolRegistry.get.mockReturnValue(tool);
            const result = await executor.execute('test-tool', { param: 'value' });
            expect(result.success).toBe(true);
            expect(result.data).toEqual({ result: 'success' });
            expect(tool.handler).toHaveBeenCalledWith({ param: 'value' });
        });
        it('应该能够执行远程工具', async () => {
            const tool = {
                name: 'remote-tool',
                description: 'Remote tool',
                category: tool_registry_1.ToolCategory.CODE,
                architecture: tool_registry_1.ToolArchitecture.REMOTE,
                parameters: {},
            };
            mockToolRegistry.get.mockReturnValue(tool);
            mockRemoteServiceClient.executeTool.mockResolvedValue({ result: 'remote-success' });
            const result = await executor.execute('remote-tool', { param: 'value' });
            expect(result.success).toBe(true);
            expect(mockRemoteServiceClient.executeTool).toHaveBeenCalledWith('remote-tool', { param: 'value' });
        });
        it('应该能够执行混合工具（本地优先）', async () => {
            const tool = {
                name: 'hybrid-tool',
                description: 'Hybrid tool',
                category: tool_registry_1.ToolCategory.FILE,
                architecture: tool_registry_1.ToolArchitecture.HYBRID,
                parameters: {},
                handler: jest.fn().mockResolvedValue({ result: 'local-success' }),
            };
            mockToolRegistry.get.mockReturnValue(tool);
            const result = await executor.execute('hybrid-tool', { param: 'value' });
            expect(result.success).toBe(true);
            expect(result.data).toEqual({ result: 'local-success' });
            expect(tool.handler).toHaveBeenCalled();
        });
        it('应该在工具不存在时返回失败', async () => {
            mockToolRegistry.get.mockReturnValue(undefined);
            const result = await executor.execute('non-existent-tool', {});
            expect(result.success).toBe(false);
            expect(result.error).toContain('not found');
        });
        it('应该验证必需参数', async () => {
            const tool = {
                name: 'test-tool',
                description: 'Test tool',
                category: tool_registry_1.ToolCategory.FILE,
                architecture: tool_registry_1.ToolArchitecture.LOCAL,
                parameters: {
                    required: ['param1'],
                },
                handler: jest.fn(),
            };
            mockToolRegistry.get.mockReturnValue(tool);
            const result = await executor.execute('test-tool', {});
            expect(result.success).toBe(false);
            expect(result.error).toContain('Required parameter');
        });
        it('应该在执行失败时返回错误', async () => {
            const tool = {
                name: 'test-tool',
                description: 'Test tool',
                category: tool_registry_1.ToolCategory.FILE,
                architecture: tool_registry_1.ToolArchitecture.LOCAL,
                parameters: {},
                handler: jest.fn().mockRejectedValue(new Error('Execution failed')),
            };
            mockToolRegistry.get.mockReturnValue(tool);
            const result = await executor.execute('test-tool', {});
            expect(result.success).toBe(false);
            expect(result.error).toBe('Execution failed');
        });
        it('应该记录执行时间', async () => {
            const tool = {
                name: 'test-tool',
                description: 'Test tool',
                category: tool_registry_1.ToolCategory.FILE,
                architecture: tool_registry_1.ToolArchitecture.LOCAL,
                parameters: {},
                handler: jest.fn().mockImplementation(() => new Promise(resolve => setTimeout(() => resolve({ result: 'success' }), 10))),
            };
            mockToolRegistry.get.mockReturnValue(tool);
            const result = await executor.execute('test-tool', {});
            expect(result.duration).toBeGreaterThan(0);
        });
        it('应该发送执行成功事件', async () => {
            const tool = {
                name: 'test-tool',
                description: 'Test tool',
                category: tool_registry_1.ToolCategory.FILE,
                architecture: tool_registry_1.ToolArchitecture.LOCAL,
                parameters: {},
                handler: jest.fn().mockResolvedValue({ result: 'success' }),
            };
            mockToolRegistry.get.mockReturnValue(tool);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await executor.execute('test-tool', {});
            expect(eventSpy).toHaveBeenCalledWith('tool:executed', expect.objectContaining({
                toolName: 'test-tool',
            }));
        });
        it('应该发送执行失败事件', async () => {
            const tool = {
                name: 'test-tool',
                description: 'Test tool',
                category: tool_registry_1.ToolCategory.FILE,
                architecture: tool_registry_1.ToolArchitecture.LOCAL,
                parameters: {},
                handler: jest.fn().mockRejectedValue(new Error('Failed')),
            };
            mockToolRegistry.get.mockReturnValue(tool);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await executor.execute('test-tool', {});
            expect(eventSpy).toHaveBeenCalledWith('tool:execution:error', expect.objectContaining({
                toolName: 'test-tool',
            }));
        });
        it('应该在 Local Service 不可用时使用本地处理函数', async () => {
            const newInjector = new dependency_injector_1.DependencyInjector();
            newInjector.setContext(mockContext);
            // 不注册 Local Service Client
            const newContext = {
                ...mockContext,
                injector: newInjector,
            };
            const tool = {
                name: 'test-tool',
                description: 'Test tool',
                category: tool_registry_1.ToolCategory.FILE,
                architecture: tool_registry_1.ToolArchitecture.LOCAL,
                parameters: {},
                handler: jest.fn().mockResolvedValue({ result: 'local-handler' }),
            };
            mockToolRegistry.get.mockReturnValue(tool);
            newInjector.register('tool-registry', mockToolRegistry);
            const newExecutor = new tool_executor_1.ToolExecutor(newContext);
            const result = await newExecutor.execute('test-tool', {});
            expect(result.success).toBe(true);
            expect(tool.handler).toHaveBeenCalled();
        });
        it('应该在混合工具本地失败时回退到远程', async () => {
            const tool = {
                name: 'hybrid-tool',
                description: 'Hybrid tool',
                category: tool_registry_1.ToolCategory.FILE,
                architecture: tool_registry_1.ToolArchitecture.HYBRID,
                parameters: {},
                handler: jest.fn().mockRejectedValue(new Error('Local failed')),
            };
            mockToolRegistry.get.mockReturnValue(tool);
            mockRemoteServiceClient.executeTool.mockResolvedValue({ result: 'remote-success' });
            const result = await executor.execute('hybrid-tool', {});
            expect(result.success).toBe(true);
            expect(mockRemoteServiceClient.executeTool).toHaveBeenCalled();
        });
    });
});
//# sourceMappingURL=tool-executor.test.js.map