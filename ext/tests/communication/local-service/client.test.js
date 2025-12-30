"use strict";
/**
 * Local Service 客户端单元测试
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("../../../src/communication/local-service/client");
const event_bus_1 = require("../../../src/core/event-bus");
const dependency_injector_1 = require("../../../src/core/dependency-injector");
const module_registry_1 = require("../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
const axios_1 = __importDefault(require("axios"));
// Mock axios
jest.mock('axios');
const mockedAxios = axios_1.default;
describe('LocalServiceClient', () => {
    let client;
    let mockContext;
    let mockAxiosInstance;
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
        // 创建 Mock axios 实例
        mockAxiosInstance = {
            get: jest.fn(),
            post: jest.fn(),
            request: jest.fn(),
        };
        mockedAxios.create.mockReturnValue(mockAxiosInstance);
        client = new client_1.LocalServiceClient(mockContext);
    });
    afterEach(() => {
        jest.clearAllMocks();
    });
    describe('healthCheck', () => {
        it('应该能够检查服务健康状态', async () => {
            mockAxiosInstance.get.mockResolvedValue({
                data: { status: 'healthy' },
            });
            const result = await client.healthCheck();
            expect(result).toBe(true);
            expect(mockAxiosInstance.get).toHaveBeenCalledWith('/health');
        });
        it('应该在服务不可用时返回 false', async () => {
            mockAxiosInstance.get.mockRejectedValue(new Error('Connection failed'));
            const result = await client.healthCheck();
            expect(result).toBe(false);
        });
        it('应该在服务状态不是 healthy 时返回 false', async () => {
            mockAxiosInstance.get.mockResolvedValue({
                data: { status: 'unhealthy' },
            });
            const result = await client.healthCheck();
            expect(result).toBe(false);
        });
    });
    describe('executeTool', () => {
        it('应该能够执行工具', async () => {
            mockAxiosInstance.request.mockResolvedValue({
                data: { success: true, result: 'tool result' },
            });
            const result = await client.executeTool('test-tool', { param: 'value' });
            expect(result).toBeDefined();
            expect(mockAxiosInstance.request).toHaveBeenCalledWith(expect.objectContaining({
                method: 'POST',
                url: '/tools/execute',
                data: expect.objectContaining({
                    tool_name: 'test-tool',
                    parameters: { param: 'value' },
                }),
            }));
        });
        it('应该能够执行工具并传递上下文', async () => {
            mockAxiosInstance.request.mockResolvedValue({
                data: { success: true },
            });
            const context = { workspace: '/path/to/workspace' };
            await client.executeTool('test-tool', { param: 'value' }, context);
            expect(mockAxiosInstance.request).toHaveBeenCalledWith(expect.objectContaining({
                method: 'POST',
                url: '/tools/execute',
                data: expect.objectContaining({
                    context,
                }),
            }));
        });
        it('应该在工具执行失败时抛出错误', async () => {
            const error = new Error('Tool execution failed');
            error.response = { status: 500, data: { error: 'Internal error' } };
            mockAxiosInstance.request.mockRejectedValue(error);
            await expect(client.executeTool('test-tool', { param: 'value' })).rejects.toMatchObject({
                success: false,
                error: expect.objectContaining({
                    code: expect.any(String),
                    message: expect.any(String),
                }),
            });
        });
    });
    describe('listTools', () => {
        it('应该能够列出所有工具', async () => {
            const mockTools = [
                { name: 'tool1', description: 'Tool 1' },
                { name: 'tool2', description: 'Tool 2' },
            ];
            // sendRequest 返回 response.data，所以这里直接返回包含 tools 的对象
            mockAxiosInstance.request.mockResolvedValue({
                data: { tools: mockTools },
            });
            const result = await client.listTools();
            expect(result).toEqual(mockTools);
            expect(mockAxiosInstance.request).toHaveBeenCalledWith(expect.objectContaining({
                method: 'GET',
                url: '/tools/list',
            }));
        });
        it('应该在工具列表为空时返回空数组', async () => {
            mockAxiosInstance.request.mockResolvedValue({
                data: { tools: [] },
            });
            const result = await client.listTools();
            expect(result).toEqual([]);
        });
    });
    describe('readFile', () => {
        it('应该能够读取文件', async () => {
            mockAxiosInstance.request.mockResolvedValue({
                data: { content: 'file content' },
            });
            const result = await client.readFile('/path/to/file');
            expect(result).toBeDefined();
            expect(mockAxiosInstance.request).toHaveBeenCalled();
        });
    });
    describe('writeFile', () => {
        it('应该能够写入文件', async () => {
            mockAxiosInstance.request.mockResolvedValue({
                data: { success: true },
            });
            await client.writeFile('/path/to/file', 'file content');
            expect(mockAxiosInstance.request).toHaveBeenCalled();
        });
    });
    describe('listFiles', () => {
        it('应该能够列出文件', async () => {
            const mockFiles = ['file1.ts', 'file2.ts'];
            mockAxiosInstance.request.mockResolvedValue({
                data: { files: mockFiles },
            });
            const result = await client.listFiles('/path/to/dir');
            expect(result).toBeDefined();
            expect(mockAxiosInstance.request).toHaveBeenCalled();
        });
        it('应该能够使用模式过滤文件', async () => {
            mockAxiosInstance.request.mockResolvedValue({
                data: { files: ['file1.ts'] },
            });
            const result = await client.listFiles('/path/to/dir', '*.ts');
            expect(result).toBeDefined();
        });
    });
    describe('previewDiff', () => {
        it('应该能够预览 Diff', async () => {
            const changes = [
                { op: 'create', path: '/new/file.ts', content: 'content' },
            ];
            mockAxiosInstance.request.mockResolvedValue({
                data: { diff: 'diff content' },
            });
            const result = await client.previewDiff(changes);
            expect(result).toBeDefined();
            expect(mockAxiosInstance.request).toHaveBeenCalledWith(expect.objectContaining({
                method: 'POST',
                url: '/diff/preview',
                data: { changes },
            }));
        });
    });
    describe('applyDiff', () => {
        it('应该能够应用 Diff', async () => {
            const changes = [
                { op: 'modify', path: '/file.ts', patch: 'patch' },
            ];
            mockAxiosInstance.request.mockResolvedValue({
                data: { success: true },
            });
            const result = await client.applyDiff(changes);
            expect(result).toBeDefined();
            expect(mockAxiosInstance.request).toHaveBeenCalledWith(expect.objectContaining({
                method: 'POST',
                url: '/diff/apply',
                data: { changes },
            }));
        });
    });
});
//# sourceMappingURL=client.test.js.map