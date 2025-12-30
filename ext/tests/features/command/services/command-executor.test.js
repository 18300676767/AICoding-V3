"use strict";
/**
 * 命令执行器单元测试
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
const command_executor_1 = require("../../../../src/features/command/services/command-executor");
const command_validator_1 = require("../../../../src/features/command/services/command-validator");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
// Mock child_process
jest.mock('child_process', () => ({
    exec: jest.fn(),
}));
describe('CommandExecutor', () => {
    let executor;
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
            vscode: vscode,
        };
        injector.setContext(mockContext);
        // Mock Local Service Client
        mockLocalServiceClient = {
            executeTool: jest.fn(),
        };
        injector.register('local-service-client', mockLocalServiceClient);
        executor = new command_executor_1.CommandExecutor(mockContext);
    });
    describe('execute', () => {
        it('应该能够执行 Shell 命令', async () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'echo',
                args: ['hello'],
            };
            mockLocalServiceClient.executeTool.mockResolvedValue({
                exitCode: 0,
                stdout: 'hello',
                stderr: '',
            });
            const result = await executor.execute(command);
            expect(result.success).toBe(true);
            expect(result.exitCode).toBe(0);
            expect(result.stdout).toBe('hello');
        });
        it('应该能够执行 VS Code 命令', async () => {
            const command = {
                type: command_validator_1.CommandType.VSCODE,
                command: 'workbench.action.files.save',
            };
            // Mock VS Code commands
            const mockExecuteCommand = jest.fn().mockResolvedValue(true);
            vscode.commands.executeCommand = mockExecuteCommand;
            const result = await executor.execute(command);
            expect(result.success).toBe(true);
            expect(mockExecuteCommand).toHaveBeenCalledWith('workbench.action.files.save', ...([]));
        });
        it('应该能够执行自定义命令', async () => {
            const command = {
                type: command_validator_1.CommandType.CUSTOM,
                command: 'custom-command',
            };
            const result = await executor.execute(command);
            expect(result.success).toBe(true);
        });
        it('应该在命令执行失败时返回失败结果', async () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'invalid-command',
            };
            mockLocalServiceClient.executeTool.mockRejectedValue(new Error('Command not found'));
            const result = await executor.execute(command);
            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
        });
        it('应该记录执行时间', async () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'echo',
                args: ['test'],
            };
            mockLocalServiceClient.executeTool.mockResolvedValue({
                exitCode: 0,
                stdout: 'test',
                stderr: '',
            });
            const result = await executor.execute(command);
            expect(result.duration).toBeGreaterThan(0);
            expect(result.duration).toBeLessThan(1000); // 应该很快
        });
        it('应该在 Local Service 不可用时使用本地执行', async () => {
            const { exec } = require('child_process');
            const { promisify } = require('util');
            const execAsync = promisify(exec);
            exec.mockImplementation((cmd, options, callback) => {
                if (callback) {
                    callback(null, { stdout: 'local output', stderr: '' });
                }
            });
            const newInjector = new dependency_injector_1.DependencyInjector();
            newInjector.setContext(mockContext);
            // 不注册 Local Service Client
            const newContext = {
                ...mockContext,
                injector: newInjector,
            };
            const newExecutor = new command_executor_1.CommandExecutor(newContext);
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'echo',
                args: ['test'],
            };
            const result = await newExecutor.execute(command);
            expect(result.success).toBe(true);
        });
    });
    describe('事件发送', () => {
        it('应该在执行成功时发送事件', async () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'echo',
                args: ['test'],
            };
            mockLocalServiceClient.executeTool.mockResolvedValue({
                exitCode: 0,
                stdout: 'test',
                stderr: '',
            });
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await executor.execute(command);
            expect(eventSpy).toHaveBeenCalledWith('tool:executed', expect.objectContaining({
                toolName: 'exec_command',
            }));
        });
        it('应该在执行失败时发送错误事件', async () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'invalid-command',
            };
            mockLocalServiceClient.executeTool.mockRejectedValue(new Error('Command failed'));
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await executor.execute(command);
            expect(eventSpy).toHaveBeenCalledWith('tool:execution:error', expect.objectContaining({
                toolName: 'exec_command',
            }));
        });
    });
});
//# sourceMappingURL=command-executor.test.js.map