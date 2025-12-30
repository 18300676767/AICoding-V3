/**
 * 命令验证器单元测试
 */

import { CommandValidator, CommandDefinition, CommandType } from '../../../../src/features/command/services/command-validator';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('CommandValidator', () => {
  let validator: CommandValidator;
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
    validator = new CommandValidator(mockContext);
  });

  describe('validate', () => {
    it('应该验证有效的 Shell 命令', () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'ls',
        args: ['-la'],
      };

      const result = validator.validate(command);
      expect(result.valid).toBe(true);
      expect(result.errors).toBeUndefined();
    });

    it('应该验证有效的 VS Code 命令', () => {
      const command: CommandDefinition = {
        type: CommandType.VSCODE,
        command: 'workbench.action.files.save',
      };

      const result = validator.validate(command);
      expect(result.valid).toBe(true);
    });

    it('应该拒绝缺少 type 的命令', () => {
      const command: any = {
        command: 'ls',
      };

      const result = validator.validate(command);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors?.some(e => e.includes('类型'))).toBe(true);
    });

    it('应该拒绝缺少 command 的命令', () => {
      const command: any = {
        type: CommandType.SHELL,
      };

      const result = validator.validate(command);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors?.some(e => e.includes('内容'))).toBe(true);
    });

    it('应该拒绝无效的命令类型', () => {
      const command: any = {
        type: 'invalid-type',
        command: 'ls',
      };

      const result = validator.validate(command);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
    });

    it('应该拒绝无效的参数类型', () => {
      const command: any = {
        type: CommandType.SHELL,
        command: 'ls',
        args: 'invalid-args',
      };

      const result = validator.validate(command);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
    });

    it('应该拒绝无效的超时时间', () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'ls',
        timeout: -1,
      };

      const result = validator.validate(command);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
    });

    it('应该警告危险命令', () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'rm -rf /',
      };

      const result = validator.validate(command);
      expect(result.valid).toBe(true);
      expect(result.warnings).toBeDefined();
      expect(result.warnings?.some(w => w.includes('危险'))).toBe(true);
    });

    it('应该警告命令连接符', () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'ls && rm file',
      };

      const result = validator.validate(command);
      expect(result.valid).toBe(true);
      expect(result.warnings).toBeDefined();
      expect(result.warnings?.some(w => w.includes('连接符'))).toBe(true);
    });
  });

  describe('isSafe', () => {
    it('应该认为安全的命令是安全的', () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'ls',
      };

      expect(validator.isSafe(command)).toBe(true);
    });

    it('应该认为有错误的命令是不安全的', () => {
      const command: any = {
        type: CommandType.SHELL,
        // 缺少 command
      };

      expect(validator.isSafe(command)).toBe(false);
    });

    it('应该认为有警告的命令是不安全的', () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'rm file',
      };

      expect(validator.isSafe(command)).toBe(false);
    });
  });

  describe('requiresConfirmation', () => {
    it('应该在命令要求确认时返回 true', () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'ls',
        requireConfirmation: true,
      };

      expect(validator.requiresConfirmation(command)).toBe(true);
    });

    it('应该在危险命令时返回 true', () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'rm file',
      };

      expect(validator.requiresConfirmation(command)).toBe(true);
    });

    it('应该在安全命令时返回 false', () => {
      const command: CommandDefinition = {
        type: CommandType.SHELL,
        command: 'ls',
      };

      expect(validator.requiresConfirmation(command)).toBe(false);
    });
  });
});

