/**
 * 配置服务
 * 
 * 管理配置的读取、写入和验证
 */

import { ModuleContext } from '../../../core/types';
import { ConfigValidator, ConfigValidationResult } from './config-validator';
import * as vscode from 'vscode';

/**
 * 配置服务类
 */
export class ConfigService {
  private context: ModuleContext;
  private validator: ConfigValidator;
  private vscode: typeof vscode;
  private configSection = 'aicoding';

  constructor(context: ModuleContext) {
    this.context = context;
    this.vscode = context.vscode;
    this.validator = new ConfigValidator(context);

    // 监听配置变化
    this.vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(this.configSection)) {
        this.handleConfigChange();
      }
    });
  }

  /**
   * 获取配置值
   * @param key 配置键
   * @param defaultValue 默认值
   * @returns 配置值
   */
  get<T = any>(key: string, defaultValue?: T): T {
    const config = this.vscode.workspace.getConfiguration(this.configSection);
    return config.get<T>(key, defaultValue as T);
  }

  /**
   * 设置配置值
   * @param key 配置键
   * @param value 配置值
   * @param target 配置目标（Global 或 Workspace）
   */
  async set(
    key: string,
    value: any,
    target: vscode.ConfigurationTarget = vscode.ConfigurationTarget.Global
  ): Promise<void> {
    const config = this.vscode.workspace.getConfiguration(this.configSection);
    await config.update(key, value, target);

    // 发送配置更新事件
    this.context.eventBus.emit('config:updated', {
      key,
      value,
      target,
    });
  }

  /**
   * 获取所有配置
   * @returns 配置对象（可修改的副本）
   */
  getAll(): Record<string, any> {
    const config = this.vscode.workspace.getConfiguration(this.configSection);
    // 创建一个可修改的配置副本
    // VS Code 的配置对象是只读的，我们需要创建一个新对象
    const configObj: Record<string, any> = {};
    
    // 使用 JSON 序列化/反序列化来创建深拷贝
    // 但首先需要获取所有配置值
    try {
      // 获取所有已知的配置项（从 package.json 中定义的配置）
      const knownKeys = [
        'localService.url',
        'localService.timeout',
        'localService.enableWebSocket',
        'remoteService.url',
        'remoteService.apiKey',
        'remoteService.timeout',
        'remoteService.wsURL',
        'remoteService.enableWebSocket',
        'autoOpenOnStartup',
        'envSnapshot.autoRefresh',
        'envSnapshot.maxGraphFiles',
        'envSnapshot.maxFileList',
        'envSnapshot.docChunkMaxDocs',
        'envSnapshot.docChunkMaxChunksPerDoc',
        'envSnapshot.docChunkSize',
        'editor.quickQuestion.enabled',
        'editor.quickQuestion.shortcut',
        'editor.codeSuggestion.enabled',
        'editor.codeSuggestion.focusDuration',
        'editor.codeSuggestion.hideDelay',
        'editor.codeSuggestion.opacity',
      ];
      
      for (const key of knownKeys) {
        const value = config.get(key);
        if (value !== undefined) {
          configObj[key] = value;
        }
      }
    } catch (error) {
      // 如果获取失败，返回空对象
      console.warn('[ConfigService] Failed to get config values:', error);
    }
    
    return configObj;
  }

  /**
   * 验证配置
   * @param config 配置对象
   * @returns 验证结果
   */
  validate(config: Record<string, any>): ConfigValidationResult {
    return this.validator.validate(config);
  }

  /**
   * 获取并验证配置
   * @returns 验证后的配置
   */
  getValidatedConfig(): {
    config: Record<string, any>;
    validation: ConfigValidationResult;
  } {
    const config = this.getAll();
    const validation = this.validator.validate(config);

    // 如果有错误，显示错误消息
    if (!validation.valid && validation.errors) {
      const errorMsg = validation.errors.map((e: any) => `${e.key}: ${e.message}`).join('; ');
      console.error('[ConfigService] Config validation failed:', errorMsg);
    }

    // 如果有警告，显示警告消息
    if (validation.warnings) {
      const warningMsg = validation.warnings.map((w: any) => `${w.key}: ${w.message}`).join('; ');
      console.warn('[ConfigService] Config validation warnings:', warningMsg);
    }

    return { config, validation };
  }

  /**
   * 处理配置变化
   */
  private handleConfigChange(): void {
    const config = this.getAll();
    const validation = this.validate(config);

    // 发送配置变化事件
    this.context.eventBus.emit('config:changed', {
      config,
      validation,
    });
  }

  /**
   * 获取配置验证器
   * @returns 配置验证器
   */
  getValidator(): ConfigValidator {
    return this.validator;
  }
}

