/**
 * 配置验证器
 * 
 * 验证配置格式、值和迁移
 */

import { ModuleContext } from '../../../core/types';

/**
 * 配置项定义
 */
export interface ConfigItemDefinition {
  /** 配置键 */
  key: string;
  
  /** 配置类型 */
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  
  /** 默认值 */
  default?: any;
  
  /** 是否必需 */
  required?: boolean;
  
  /** 验证函数 */
  validator?: (value: any) => boolean;
  
  /** 错误消息 */
  errorMessage?: string;
}

/**
 * 配置验证结果
 */
export interface ConfigValidationResult {
  /** 是否有效 */
  valid: boolean;
  
  /** 错误信息 */
  errors?: Array<{ key: string; message: string }>;
  
  /** 警告信息 */
  warnings?: Array<{ key: string; message: string }>;
}

/**
 * 配置验证器类
 */
export class ConfigValidator {
  private context: ModuleContext;
  private definitions: Map<string, ConfigItemDefinition> = new Map();

  constructor(context: ModuleContext) {
    this.context = context;
    this.registerDefaultDefinitions();
  }

  /**
   * 注册配置项定义
   * @param definition 配置项定义
   */
  registerDefinition(definition: ConfigItemDefinition): void {
    this.definitions.set(definition.key, definition);
  }

  /**
   * 注册多个配置项定义
   * @param definitions 配置项定义数组
   */
  registerDefinitions(definitions: ConfigItemDefinition[]): void {
    definitions.forEach(def => this.registerDefinition(def));
  }

  /**
   * 验证配置
   * @param config 配置对象
   * @returns 验证结果
   */
  validate(config: Record<string, any>): ConfigValidationResult {
    const errors: Array<{ key: string; message: string }> = [];
    const warnings: Array<{ key: string; message: string }> = [];

    // 验证所有已注册的配置项
    for (const [key, definition] of this.definitions.entries()) {
      const value = config[key];

      // 检查必需项
      if (definition.required && (value === undefined || value === null)) {
        errors.push({
          key,
          message: `配置项 "${key}" 是必需的`,
        });
        continue;
      }

      // 如果值为 undefined，使用默认值进行验证（但不修改原配置对象）
      const actualValue = value === undefined && definition.default !== undefined 
        ? definition.default 
        : value;

      // 如果值为 null 或 undefined，跳过类型检查
      if (actualValue === null || actualValue === undefined) {
        continue;
      }

      // 验证类型
      const typeError = this.validateType(key, actualValue, definition.type);
      if (typeError) {
        errors.push(typeError);
        continue;
      }

      // 验证自定义验证器
      if (definition.validator) {
        try {
          if (!definition.validator(actualValue)) {
            errors.push({
              key,
              message: definition.errorMessage || `配置项 "${key}" 验证失败`,
            });
          }
        } catch (error: any) {
          errors.push({
            key,
            message: `配置项 "${key}" 验证出错: ${error.message}`,
          });
        }
      }
    }

    // 检查未知的配置项（只对明显无效的配置项发出警告）
    // 注意：由于配置项可能包含嵌套结构，我们只检查顶级键
    // 对于已知配置项的子项，不发出警告
    const knownTopLevelKeys = [
      'autoOpenOnStartup',
      'localService',
      'remoteService',
      'envSnapshot',
      'editor',
    ];
    
    for (const key of Object.keys(config)) {
      if (!this.definitions.has(key)) {
        // 检查是否是已知顶级键的子项
        const isKnownSubKey = knownTopLevelKeys.some(topKey => key.startsWith(topKey + '.'));
        if (!isKnownSubKey) {
          warnings.push({
            key,
            message: `未知的配置项: ${key}`,
          });
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors.length > 0 ? errors : undefined,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }

  /**
   * 验证类型
   * @param key 配置键
   * @param value 配置值
   * @param expectedType 期望类型
   * @returns 错误信息（如果有）
   */
  private validateType(
    key: string,
    value: any,
    expectedType: string
  ): { key: string; message: string } | null {
    const actualType = this.getType(value);

    if (actualType !== expectedType) {
      return {
        key,
        message: `配置项 "${key}" 类型错误: 期望 ${expectedType}，实际 ${actualType}`,
      };
    }

    return null;
  }

  /**
   * 获取值的类型
   * @param value 值
   * @returns 类型字符串
   */
  private getType(value: any): string {
    if (value === null) {
      return 'null';
    }

    if (Array.isArray(value)) {
      return 'array';
    }

    return typeof value;
  }

  /**
   * 注册默认配置定义
   */
  private registerDefaultDefinitions(): void {
    // 自动打开配置
    this.registerDefinition({
      key: 'autoOpenOnStartup',
      type: 'boolean',
      default: true,
    });

    // Local Service 配置
    this.registerDefinition({
      key: 'localService.url',
      type: 'string',
      default: 'http://localhost:3001',
    });

    this.registerDefinition({
      key: 'localService.timeout',
      type: 'number',
      default: 30000,
      validator: (value) => value > 0,
      errorMessage: '超时时间必须是正数',
    });

    this.registerDefinition({
      key: 'localService.enableWebSocket',
      type: 'boolean',
      default: false,
    });

    // Remote Service 配置
    this.registerDefinition({
      key: 'remoteService.url',
      type: 'string',
      default: 'http://localhost:8001',
    });

    this.registerDefinition({
      key: 'remoteService.apiKey',
      type: 'string',
      required: false,
    });

    this.registerDefinition({
      key: 'remoteService.timeout',
      type: 'number',
      default: 60000,
      validator: (value) => value > 0,
      errorMessage: '超时时间必须是正数',
    });

    this.registerDefinition({
      key: 'remoteService.wsURL',
      type: 'string',
      default: 'ws://localhost:8001/ws',
    });

    this.registerDefinition({
      key: 'remoteService.enableWebSocket',
      type: 'boolean',
      default: true,
    });

    // 环境快照配置
    this.registerDefinition({
      key: 'envSnapshot.autoRefresh',
      type: 'boolean',
      default: true,
    });

    this.registerDefinition({
      key: 'envSnapshot.maxGraphFiles',
      type: 'number',
      default: 500,
      validator: (value) => value > 0,
      errorMessage: '最大文件数必须是正数',
    });

    this.registerDefinition({
      key: 'envSnapshot.maxFileList',
      type: 'number',
      default: 2000,
      validator: (value) => value > 0,
      errorMessage: '最大文件列表数必须是正数',
    });

    this.registerDefinition({
      key: 'envSnapshot.docChunkMaxDocs',
      type: 'number',
      default: 5,
      validator: (value) => value > 0,
      errorMessage: '最大文档数必须是正数',
    });

    this.registerDefinition({
      key: 'envSnapshot.docChunkMaxChunksPerDoc',
      type: 'number',
      default: 10,
      validator: (value) => value > 0,
      errorMessage: '每个文档的最大块数必须是正数',
    });

    this.registerDefinition({
      key: 'envSnapshot.docChunkSize',
      type: 'number',
      default: 800,
      validator: (value) => value > 0,
      errorMessage: '文档块大小必须是正数',
    });

    // 编辑器快速问答配置
    this.registerDefinition({
      key: 'editor.quickQuestion.enabled',
      type: 'boolean',
      default: true,
    });

    this.registerDefinition({
      key: 'editor.quickQuestion.shortcut',
      type: 'string',
      default: 'ctrl+shift+k',
    });

    // 编辑器代码提示配置
    this.registerDefinition({
      key: 'editor.codeSuggestion.enabled',
      type: 'boolean',
      default: true,
    });

    this.registerDefinition({
      key: 'editor.codeSuggestion.focusDuration',
      type: 'number',
      default: 3000,
      validator: (value) => value >= 0 && value <= 60000,
      errorMessage: '聚焦时间必须在 0-60000 毫秒之间',
    });

    this.registerDefinition({
      key: 'editor.codeSuggestion.hideDelay',
      type: 'number',
      default: 200,
      validator: (value) => value >= 0,
      errorMessage: '隐藏延迟必须大于等于 0',
    });

    this.registerDefinition({
      key: 'editor.codeSuggestion.opacity',
      type: 'number',
      default: 0.4,
      validator: (value) => value >= 0 && value <= 1,
      errorMessage: '透明度必须在 0-1 之间',
    });
  }

  /**
   * 迁移配置（从旧版本到新版本）
   * @param oldConfig 旧配置
   * @param fromVersion 源版本
   * @param toVersion 目标版本
   * @returns 迁移后的配置
   */
  migrateConfig(
    oldConfig: Record<string, any>,
    fromVersion: string,
    toVersion: string
  ): Record<string, any> {
    const newConfig = { ...oldConfig };

    // 这里可以实现版本迁移逻辑
    // 例如：重命名配置键、转换配置值等

    return newConfig;
  }
}

