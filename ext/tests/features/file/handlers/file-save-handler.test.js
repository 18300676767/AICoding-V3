"use strict";
/**
 * File 保存处理器单元测试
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
const file_save_handler_1 = require("../../../../src/features/file/handlers/file-save-handler");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('FileSaveHandler', () => {
    let handler;
    let mockContext;
    let mockOperationService;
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
        mockOperationService = {
            writeFile: jest.fn().mockResolvedValue(undefined),
            createFile: jest.fn().mockResolvedValue(undefined),
        };
        injector.register('file-operation-service', mockOperationService);
        handler = new file_save_handler_1.FileSaveHandler(mockContext);
    });
    describe('handle', () => {
        it('应该能够保存文件', async () => {
            await handler.handle({
                path: '/path/to/file.ts',
                content: 'file content',
            });
            expect(mockOperationService.writeFile).toHaveBeenCalledWith('/path/to/file.ts', 'file content');
        });
        it('应该发送文件保存事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler.handle({
                path: '/path/to/file.ts',
                content: 'file content',
            });
            expect(eventSpy).toHaveBeenCalledWith('file:saved', expect.objectContaining({
                path: '/path/to/file.ts',
            }));
        });
        it('应该在文件不存在时创建文件', async () => {
            mockOperationService.writeFile.mockRejectedValue(new Error('File not found'));
            await handler.handle({
                path: '/path/to/new-file.ts',
                content: 'file content',
                createIfNotExists: true,
            });
            expect(mockOperationService.createFile).toHaveBeenCalledWith('/path/to/new-file.ts', 'file content');
        });
        it('应该在保存失败时发送错误事件', async () => {
            mockOperationService.writeFile.mockRejectedValue(new Error('Save failed'));
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await handler.handle({
                path: '/path/to/file.ts',
                content: 'file content',
            });
            expect(eventSpy).toHaveBeenCalledWith('file:save:error', expect.objectContaining({
                path: '/path/to/file.ts',
            }));
        });
    });
});
//# sourceMappingURL=file-save-handler.test.js.map