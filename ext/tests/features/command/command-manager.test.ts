/**
 * Command 管理器单元测试
 */

import { CommandManager } from '../../../../src/features/command/command-manager';
import { CommandDefinition, CommandType } from '../../../../src/features/command/services/command-validator';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('CommandManager', () => {
  let manager: CommandManager;
  let mockContext: ModuleContext;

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
    manager = new CommandManager();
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
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'echo',
        args: ['test'],
      };

      const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      // Mock executor
      const executor = manager.getExecutor();
      jest.spyOn(executor!, 'execute').mockResolvedValue({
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
      const command: any = {
        type: CommandType.SHELL,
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
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'rm file',
        requireConfirmation: true,
      };

      const showWarningSpy = jest.spyOn(mockContext.vscode.window, 'showWarningMessage')
        .mockResolvedValue('取消' as any);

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
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'invalid-command',
      };

      const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');

      // Mock executor
      const executor = manager.getExecutor();
      jest.spyOn(executor!, 'execute').mockResolvedValue({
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

