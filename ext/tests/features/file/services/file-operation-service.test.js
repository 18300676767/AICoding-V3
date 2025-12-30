"use strict";
/**
 * File 操作服务单元测试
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
const file_operation_service_1 = require("../../../../src/features/file/services/file-operation-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('FileOperationService', () => {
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
                    fs: {
                        readFile: jest.fn(),
                        writeFile: jest.fn(),
                        createDirectory: jest.fn(),
                        delete: jest.fn(),
                    },
                    workspaceFolders: [{
                            uri: { fsPath: '/workspace' },
                        }],
                },
            },
        };
        injector.setContext(mockContext);
        // Mock Local Service Client
        mockLocalServiceClient = {
            readFile: jest.fn(),
            writeFile: jest.fn(),
        };
        injector.register('local-service-client', mockLocalServiceClient);
        service = new file_operation_service_1.FileOperationService(mockContext);
    });
    describe('readFile', () => {
        it('应该能够读取文件', async () => {
            const mockUri = vscode.Uri.file('/path/to/file.ts');
            mockContext.vscode.workspace.fs.readFile.mockResolvedValue(Buffer.from('file content'));
            const content = await service.readFile('/path/to/file.ts');
            expect(content).toBe('file content');
            expect(mockContext.vscode.workspace.fs.readFile).toHaveBeenCalledWith(mockUri);
        });
        it('应该在文件不存在时抛出错误', async () => {
            mockContext.vscode.workspace.fs.readFile.mockRejectedValue(new Error('File not found'));
            await expect(service.readFile('/path/to/non-existent.ts')).rejects.toThrow('File not found');
        });
    });
    describe('writeFile', () => {
        it('应该能够写入文件', async () => {
            const mockUri = vscode.Uri.file('/path/to/file.ts');
            mockContext.vscode.workspace.fs.writeFile.mockResolvedValue(undefined);
            await service.writeFile('/path/to/file.ts', 'file content');
            expect(mockContext.vscode.workspace.fs.writeFile).toHaveBeenCalledWith(mockUri, Buffer.from('file content', 'utf-8'));
        });
        it('应该发送文件写入事件', async () => {
            mockContext.vscode.workspace.fs.writeFile.mockResolvedValue(undefined);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.writeFile('/path/to/file.ts', 'file content');
            expect(eventSpy).toHaveBeenCalledWith('file:written', expect.objectContaining({
                path: '/path/to/file.ts',
            }));
        });
    });
    describe('createFile', () => {
        it('应该能够创建文件', async () => {
            const mockUri = vscode.Uri.file('/path/to/new-file.ts');
            mockContext.vscode.workspace.fs.writeFile.mockResolvedValue(undefined);
            await service.createFile('/path/to/new-file.ts', 'file content');
            expect(mockContext.vscode.workspace.fs.writeFile).toHaveBeenCalledWith(mockUri, Buffer.from('file content', 'utf-8'));
        });
        it('应该发送文件创建事件', async () => {
            mockContext.vscode.workspace.fs.writeFile.mockResolvedValue(undefined);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.createFile('/path/to/new-file.ts', 'file content');
            expect(eventSpy).toHaveBeenCalledWith('file:created', expect.objectContaining({
                path: '/path/to/new-file.ts',
            }));
        });
    });
    describe('deleteFile', () => {
        it('应该能够删除文件', async () => {
            const mockUri = vscode.Uri.file('/path/to/file.ts');
            mockContext.vscode.workspace.fs.delete.mockResolvedValue(undefined);
            await service.deleteFile('/path/to/file.ts');
            expect(mockContext.vscode.workspace.fs.delete).toHaveBeenCalledWith(mockUri);
        });
        it('应该发送文件删除事件', async () => {
            mockContext.vscode.workspace.fs.delete.mockResolvedValue(undefined);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.deleteFile('/path/to/file.ts');
            expect(eventSpy).toHaveBeenCalledWith('file:deleted', expect.objectContaining({
                path: '/path/to/file.ts',
            }));
        });
    });
    describe('exists', () => {
        it('应该检查文件是否存在', async () => {
            const mockUri = vscode.Uri.file('/path/to/file.ts');
            mockContext.vscode.workspace.fs.readFile.mockResolvedValue(Buffer.from('content'));
            const exists = await service.exists('/path/to/file.ts');
            expect(exists).toBe(true);
        });
        it('应该在文件不存在时返回 false', async () => {
            mockContext.vscode.workspace.fs.readFile.mockRejectedValue(new Error('File not found'));
            const exists = await service.exists('/path/to/non-existent.ts');
            expect(exists).toBe(false);
        });
    });
});
//# sourceMappingURL=file-operation-service.test.js.map