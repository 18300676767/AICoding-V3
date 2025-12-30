"use strict";
/**
 * Command 管理器单元测试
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
const command_manager_1 = require("../../../../src/features/command/command-manager");
const command_validator_1 = require("../../../../src/features/command/services/command-validator");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('CommandManager', () => {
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
        manager = new command_manager_1.CommandManager();
    });
    describe('init', () => {
        it('应该能够初始化 Command 管理器', async () => {
            await manager.init(mockContext);
            const validator = manager.getValidator();
            expect(validator).toBeDefined();
            const executor = manager.getExecutor();
            expect(executor).toBeDefined();
        });
        it('应该注册服务到依赖注入容器', async () => {
            await manager.init(mockContext);
            expect(mockContext.injector.has('command-validator')).toBe(true);
            expect(mockContext.injector.has('command-executor')).toBe(true);
        });
        it('应该监听命令相关事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'on');
            await manager.init(mockContext);
            expect(eventSpy).toHaveBeenCalledWith('command:execute', expect.any(Function));
            expect(eventSpy).toHaveBeenCalledWith('command:action:execute', expect.any(Function));
        });
    });
    describe('destroy', () => {
        it('应该能够销毁 Command 管理器', async () => {
            await manager.init(mockContext);
            await manager.destroy();
            // 验证没有抛出错误
            expect(() => manager.destroy()).not.toThrow();
        });
    });
    describe('命令执行处理', () => {
        beforeEach(async () => {
            await manager.init(mockContext);
        });
        it('应该处理有效的命令执行', async () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'echo',
                args: ['test'],
            };
            const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            // Mock executor
            const executor = manager.getExecutor();
            jest.spyOn(executor, 'execute').mockResolvedValue({
                success: true,
                exitCode: 0,
                stdout: 'test',
                stderr: '',
                duration: 10,
                toolName: 'test',
            });
            mockContext.eventBus.emit('command:execute', {
                command,
                skipValidation: false,
                skipConfirmation: true,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(eventSpy).toHaveBeenCalledWith('command:execution:start', expect.objectContaining({
                command,
            }));
        });
        it('应该在命令验证失败时显示错误', async () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                // 缺少 command
            };
            const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');
            mockContext.eventBus.emit('command:execute', {
                command,
                skipValidation: false,
                skipConfirmation: true,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(showErrorSpy).toHaveBeenCalled();
        });
        it('应该在需要确认时显示确认对话框', async () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'rm file',
                requireConfirmation: true,
            };
            const showWarningSpy = jest.spyOn(mockContext.vscode.window, 'showWarningMessage')
                .mockResolvedValue('取消');
            mockContext.eventBus.emit('command:execute', {
                command,
                skipValidation: false,
                skipConfirmation: false,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(showWarningSpy).toHaveBeenCalled();
        });
        it('应该在命令执行失败时显示错误', async () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'invalid-command',
            };
            const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');
            // Mock executor
            const executor = manager.getExecutor();
            jest.spyOn(executor, 'execute').mockResolvedValue({
                success: false,
                exitCode: 1,
                stdout: '',
                stderr: 'Command not found',
                duration: 10,
                toolName: 'test',
                error: 'Command not found',
            });
            mockContext.eventBus.emit('command:execute', {
                command,
                skipValidation: false,
                skipConfirmation: true,
            });
            // 等待异步处理
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(showErrorSpy).toHaveBeenCalled();
        });
    });
    describe('getValidator', () => {
        it('应该返回命令验证器', async () => {
            await manager.init(mockContext);
            const validator = manager.getValidator();
            expect(validator).toBeDefined();
        });
    });
    describe('getExecutor', () => {
        it('应该返回命令执行器', async () => {
            await manager.init(mockContext);
            const executor = manager.getExecutor();
            expect(executor).toBeDefined();
        });
    });
});
//# sourceMappingURL=command-manager.test.js.map