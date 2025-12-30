"use strict";
/**
 * Config 管理器单元测试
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
const config_manager_1 = require("../../../../src/features/config/config-manager");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('ConfigManager', () => {
    let manager;
    let mockContext;
    let mockWorkspaceConfig;
    beforeEach(() => {
        const eventBus = new event_bus_1.EventBus();
        const injector = new dependency_injector_1.DependencyInjector();
        const registry = new module_registry_1.ModuleRegistry();
        // Mock workspace configuration
        mockWorkspaceConfig = {
            get: jest.fn(),
            update: jest.fn(),
        };
        const mockWorkspace = {
            getConfiguration: jest.fn().mockReturnValue(mockWorkspaceConfig),
            onDidChangeConfiguration: jest.fn(),
        };
        mockContext = {
            eventBus,
            injector,
            registry,
            vscode: {
                ...vscode,
                workspace: mockWorkspace,
                window: {
                    showErrorMessage: jest.fn(),
                },
            },
        };
        injector.setContext(mockContext);
        manager = new config_manager_1.ConfigManager();
    });
    describe('init', () => {
        it('应该能够初始化 Config 管理器', async () => {
            await manager.init(mockContext);
            const configService = manager.getConfigService();
            expect(configService).toBeDefined();
        });
        it('应该注册服务到依赖注入容器', async () => {
            await manager.init(mockContext);
            expect(mockContext.injector.has('config-service')).toBe(true);
        });
        it('应该监听配置相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('config:get', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('config:set', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('config:validate', expect.any(Function));
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 Config 管理器', async () => {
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
        it('应该处理配置获取事件', async () => {
            mockWorkspaceConfig.get.mockReturnValue('http://localhost:3001');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            mockContext.eventBus.emit('config:get', {
                key: 'localService.url',
                defaultValue: 'http://localhost:3001',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(eventSpy).toHaveBeenCalledWith('config:value', expect.objectContaining({
                key: 'localService.url',
            }));
        });
        it('应该处理配置设置事件', async () => {
            mockWorkspaceConfig.update.mockResolvedValue(undefined);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            mockContext.eventBus.emit('config:set', {
                key: 'localService.url',
                value: 'http://localhost:3002',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(eventSpy).toHaveBeenCalledWith('config:set:success', expect.objectContaining({
                key: 'localService.url',
            }));
        });
        it('应该在配置设置失败时显示错误', async () => {
            mockWorkspaceConfig.update.mockRejectedValue(new Error('Update failed'));
            const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');
            mockContext.eventBus.emit('config:set', {
                key: 'localService.url',
                value: 'http://localhost:3002',
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(showErrorSpy).toHaveBeenCalled();
        });
        it('应该处理配置验证事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            mockContext.eventBus.emit('config:validate', {
                config: { 'aicoding.localService.url': 'http://localhost:3001' },
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 10));
            expect(eventSpy).toHaveBeenCalledWith('config:validation:result', expect.objectContaining({
                validation: expect.any(Object),
            }));
        });
    });
    describe('getConfigService', () => {
        it('应该返回配置服务', async () => {
            await manager.init(mockContext);
            const configService = manager.getConfigService();
            expect(configService).toBeDefined();
        });
    });
});
//# sourceMappingURL=config-manager.test.js.map