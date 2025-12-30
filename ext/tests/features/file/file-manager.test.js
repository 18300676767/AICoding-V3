"use strict";
/**
 * File 管理器单元测试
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
const file_manager_1 = require("../../../../src/features/file/file-manager");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('FileManager', () => {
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
        manager = new file_manager_1.FileManager();
    });
    describe('init', () => {
        it('应该能够初始化 File 管理器', async () => {
            await manager.init(mockContext);
            const operationService = manager.getOperationService();
            expect(operationService).toBeDefined();
        });
        it('应该注册服务到依赖注入容器', async () => {
            await manager.init(mockContext);
            expect(mockContext.injector.has('file-operation-service')).toBe(true);
        });
        it('应该监听文件相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('file:open', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('file:save', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('file:read', expect.any(Function));
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 File 管理器', async () => {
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
        it('应该处理文件打开事件', async () => {
            const openHandler = manager.getOpenHandler();
            const handleSpy = jest.spyOn(openHandler, 'handle');
            mockContext.eventBus.emit('file:open', {
                path: '/path/to/file.ts',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(handleSpy).toHaveBeenCalled();
        });
        it('应该处理文件保存事件', async () => {
            const saveHandler = manager.getSaveHandler();
            const handleSpy = jest.spyOn(saveHandler, 'handle');
            mockContext.eventBus.emit('file:save', {
                path: '/path/to/file.ts',
                content: 'file content',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(handleSpy).toHaveBeenCalled();
        });
        it('应该处理文件读取事件', async () => {
            const operationService = manager.getOperationService();
            const readSpy = jest.spyOn(operationService, 'readFile').mockResolvedValue('file content');
            mockContext.eventBus.emit('file:read', {
                path: '/path/to/file.ts',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(readSpy).toHaveBeenCalledWith('/path/to/file.ts');
        });
    });
    describe('getOperationService', () => {
        it('应该返回文件操作服务', async () => {
            await manager.init(mockContext);
            const operationService = manager.getOperationService();
            expect(operationService).toBeDefined();
        });
    });
    describe('getOpenHandler', () => {
        it('应该返回文件打开处理器', async () => {
            await manager.init(mockContext);
            const openHandler = manager.getOpenHandler();
            expect(openHandler).toBeDefined();
        });
    });
    describe('getSaveHandler', () => {
        it('应该返回文件保存处理器', async () => {
            await manager.init(mockContext);
            const saveHandler = manager.getSaveHandler();
            expect(saveHandler).toBeDefined();
        });
    });
});
//# sourceMappingURL=file-manager.test.js.map