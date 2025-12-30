/**
 * Config 管理器
 * 
 * 协调配置功能的所有组件
 */

import { IModule, ModuleContext } from '../../core/types';
import { ConfigService } from './services/config-service';
import * as vscode from 'vscode';

/**
 * Config 管理器类
 */
export class ConfigManager implements IModule {
  name = 'config-manager';
  version = '1.0.0';
  dependencies = [];

  private context: ModuleContext | null = null;
  private configService: ConfigService | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 创建配置服务
    this.configService = new ConfigService(context);

    // 注册服务
    context.injector.register('config-service', this.configService);

    // 验证初始配置
    const { config, validation } = this.configService.getValidatedConfig();
    if (!validation.valid) {
      console.warn('[ConfigManager] Initial config validation failed:', validation.errors);
    }

    // 注册命令
    const editConfigCommand = context.vscode.commands.registerCommand(
      'aicoding.editConfig',
      () => {
        // 打开配置编辑器
        context.vscode.commands.executeCommand('workbench.action.openSettings', '@ext:aicoding-extension');
      }
    );

    const refreshConfigCommand = context.vscode.commands.registerCommand(
      'aicoding.refreshConfig',
      () => {
        context.eventBus.emit('config:validate', {});
        context.vscode.window.showInformationMessage('配置已刷新');
      }
    );

    // 注册到扩展上下文
    if (context.extensionContext) {
      context.extensionContext.subscriptions.push(
        editConfigCommand,
        refreshConfigCommand
      );
    }

    // 监听配置相关事件
    context.eventBus.on('config:get', this.handleGet.bind(this));
    context.eventBus.on('config:set', this.handleSet.bind(this));
    context.eventBus.on('config:validate', this.handleValidate.bind(this));

    console.log('[ConfigManager] Config manager initialized');
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理配置获取
   */
  private async handleGet(data: { key: string; defaultValue?: any }): Promise<void> {
    if (!this.context || !this.configService) {
      return;
    }

    const { key, defaultValue } = data;
    const value = this.configService.get(key, defaultValue);

    // 发送配置值事件
    this.context.eventBus.emit('config:value', {
      key,
      value,
    });
  }

  /**
   * 处理配置设置
   */
  private async handleSet(data: {
    key: string;
    value: any;
    target?: vscode.ConfigurationTarget;
  }): Promise<void> {
    if (!this.context || !this.configService) {
      return;
    }

    try {
      const { key, value, target } = data;
      await this.configService.set(key, value, target);

      // 发送配置设置成功事件
      this.context.eventBus.emit('config:set:success', {
        key,
        value,
      });
    } catch (error: any) {
      console.error('[ConfigManager] Failed to set config:', error);

      const errorMsg = `配置设置失败: ${error.message || 'Unknown error'}`;
      this.context.vscode.window.showErrorMessage(errorMsg);

      this.context.eventBus.emit('config:set:error', {
        key: data.key,
        error: errorMsg,
      });
    }
  }

  /**
   * 处理配置验证
   */
  private handleValidate(data: { config?: Record<string, any> }): void {
    if (!this.context || !this.configService) {
      return;
    }

    const config = data.config || this.configService.getAll();
    const validation = this.configService.validate(config);

    // 发送验证结果事件
    this.context.eventBus.emit('config:validation:result', {
      config,
      validation,
    });
  }

  /**
   * 获取配置服务
   * @returns 配置服务
   */
  getConfigService(): ConfigService | null {
    return this.configService;
  }
}

