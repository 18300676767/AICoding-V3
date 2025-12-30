/**
 * 命令验证器
 * 
 * 验证命令格式、参数和权限
 */

import { ModuleContext } from '../../../core/types';

/**
 * 命令类型
 */
export enum CommandType {
  SHELL = 'shell',
  VSCODE = 'vscode',
  CUSTOM = 'custom',
}

/**
 * 命令定义
 */
export interface CommandDefinition {
  /** 命令类型 */
  type: CommandType;
  
  /** 命令内容 */
  command: string;
  
  /** 命令参数 */
  args?: string[];
  
  /** 工作目录 */
  cwd?: string;
  
  /** 环境变量 */
  env?: Record<string, string>;
  
  /** 是否需要确认 */
  requireConfirmation?: boolean;
  
  /** 超时时间（毫秒） */
  timeout?: number;
}

/**
 * 命令验证结果
 */
export interface CommandValidationResult {
  /** 是否有效 */
  valid: boolean;
  
  /** 错误信息 */
  errors?: string[];
  
  /** 警告信息 */
  warnings?: string[];
}

/**
 * 命令验证器类
 */
export class CommandValidator {
  private context: ModuleContext;
  private dangerousCommands: Set<string> = new Set([
    'rm', 'rmdir', 'del', 'rd',
    'format', 'fdisk',
    'sudo', 'su',
    'chmod', 'chown',
  ]);

  constructor(context: ModuleContext) {
    this.context = context;
  }

  /**
   * 验证命令
   * @param command 命令定义
   * @returns 验证结果
   */
  validate(command: CommandDefinition): CommandValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // 验证基本字段
    if (!command.type) {
      errors.push('命令类型不能为空');
    }

    if (!command.command || typeof command.command !== 'string') {
      errors.push('命令内容不能为空');
    }

    // 验证命令类型
    if (command.type && !Object.values(CommandType).includes(command.type)) {
      errors.push(`无效的命令类型: ${command.type}`);
    }

    // 验证命令内容
    if (command.command) {
      const validation = this.validateCommandContent(command.command, command.type);
      errors.push(...validation.errors);
      warnings.push(...validation.warnings);
    }

    // 验证参数
    if (command.args && !Array.isArray(command.args)) {
      errors.push('命令参数必须是数组');
    }

    // 验证工作目录
    if (command.cwd && typeof command.cwd !== 'string') {
      errors.push('工作目录必须是字符串');
    }

    // 验证超时时间
    if (command.timeout !== undefined) {
      if (typeof command.timeout !== 'number' || command.timeout <= 0) {
        errors.push('超时时间必须是正数');
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors.length > 0 ? errors : undefined,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }

  /**
   * 验证命令内容
   * @param command 命令字符串
   * @param type 命令类型
   * @returns 验证结果
   */
  private validateCommandContent(
    command: string,
    type?: CommandType
  ): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    // 检查危险命令
    const commandParts = command.trim().split(/\s+/);
    const baseCommand = commandParts[0].toLowerCase();

    if (this.dangerousCommands.has(baseCommand)) {
      warnings.push(`检测到潜在危险命令: ${baseCommand}`);
    }

    // 检查命令长度
    if (command.length > 10000) {
      errors.push('命令内容过长（超过 10000 字符）');
    }

    // 检查特殊字符（根据命令类型）
    if (type === CommandType.SHELL) {
      // Shell 命令可以包含特殊字符，但需要检查注入风险
      if (command.includes('&&') || command.includes('||') || command.includes(';')) {
        warnings.push('命令包含命令连接符，可能存在安全风险');
      }
    }

    return { errors, warnings };
  }

  /**
   * 验证命令是否安全
   * @param command 命令定义
   * @returns 是否安全
   */
  isSafe(command: CommandDefinition): boolean {
    const validation = this.validate(command);
    
    // 如果有错误，不安全
    if (!validation.valid) {
      return false;
    }

    // 如果有严重警告，需要确认
    if (validation.warnings && validation.warnings.length > 0) {
      return false;
    }

    return true;
  }

  /**
   * 检查命令是否需要确认
   * @param command 命令定义
   * @returns 是否需要确认
   */
  requiresConfirmation(command: CommandDefinition): boolean {
    // 如果命令明确要求确认
    if (command.requireConfirmation) {
      return true;
    }

    // 检查是否是危险命令
    if (command.command) {
      const commandParts = command.command.trim().split(/\s+/);
      const baseCommand = commandParts[0].toLowerCase();
      
      if (this.dangerousCommands.has(baseCommand)) {
        return true;
      }
    }

    return false;
  }
}

