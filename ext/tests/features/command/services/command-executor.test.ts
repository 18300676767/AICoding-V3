/**
 * 命令执行器单元测试
 */

import { CommandExecutor, CommandExecutionResult } from '../../../../src/features/command/services/command-executor';
import { CommandDefinition, CommandType } from '../../../../src/features/command/services/command-validator';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { LocalServiceClient } from '../../../../src/communication/local-service/client';
import * as vscode from 'vscode';

// Mock child_process
jest.mock('child_process', () => ({
  exec: jest.fn(),
}));

describe('CommandExecutor', () => {
  let executor: CommandExecutor;
  let mockContext: ModuleContext;
  let mockLocalServiceClient: jest.Mocked<LocalServiceClient>;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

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
    } as any;

    injector.register('local-service-client', mockLocalServiceClient);

    executor = new CommandExecutor(mockContext);
  });

  describe('execute', () => {
    it('应该能够执行 Shell 命令', async () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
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
      const command: CommandDefinition = {
        type: CommandType.VSCODE,
        command: 'workbench.action.files.save',
      };

      // Mock VS Code commands
      const mockExecuteCommand = jest.fn().mockResolvedValue(true);
      (vscode.commands.executeCommand as any) = mockExecuteCommand;

      const result = await executor.execute(command);

      expect(result.success).toBe(true);
      expect(mockExecuteCommand).toHaveBeenCalledWith(
        'workbench.action.files.save',
        ...([])
      );
    });

    it('应该能够执行自定义命令', async () => {
      const command: CommandDefinition = {
        type: CommandType.CUSTOM,
        command: 'custom-command',
      };

      const result = await executor.execute(command);

      expect(result.success).toBe(true);
    });

    it('应该在命令执行失败时返回失败结果', async () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'invalid-command',
      };

      mockLocalServiceClient.executeTool.mockRejectedValue(
        new Error('Command not found')
      );

      const result = await executor.execute(command);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('应该记录执行时间', async () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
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

      exec.mockImplementation((cmd: string, options: any, callback: any) => {
        if (callback) {
          callback(null, { stdout: 'local output', stderr: '' });
        }
      });

      const newInjector = new DependencyInjector();
      newInjector.setContext(mockContext);
      // 不注册 Local Service Client

      const newContext = {
        ...mockContext,
        injector: newInjector,
      };

      const newExecutor = new CommandExecutor(newContext);

      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'echo',
        args: ['test'],
      };

      const result = await newExecutor.execute(command);

      expect(result.success).toBe(true);
    });
  });

  describe('事件发送', () => {
    it('应该在执行成功时发送事件', async () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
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
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'invalid-command',
      };

      mockLocalServiceClient.executeTool.mockRejectedValue(
        new Error('Command failed')
      );

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await executor.execute(command);

      expect(eventSpy).toHaveBeenCalledWith('tool:execution:error', expect.objectContaining({
        toolName: 'exec_command',
      }));
    });
  });
});

