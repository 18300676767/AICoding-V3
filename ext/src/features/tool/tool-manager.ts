/**
 * Tool 管理器
 * 
 * 协调工具功能的所有组件
 */

import { IModule, ModuleContext } from '../../core/types';
import { ToolRegistry, ToolDefinition } from './services/tool-registry';
import { ToolExecutor, ToolExecutionResult } from './services/tool-executor';
import * as vscode from 'vscode';

/**
 * Tool 管理器类
 */
export class ToolManager implements IModule {
  name = 'tool-manager';
  version = '1.0.0';
  dependencies = ['communication-manager'];

  private context: ModuleContext | null = null;
  private registry: ToolRegistry | null = null;
  private executor: ToolExecutor | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 创建服务
    this.registry = new ToolRegistry(context);
    this.executor = new ToolExecutor(context);

    // 注册服务
    context.injector.register('tool-registry', this.registry);
    context.injector.register('tool-executor', this.executor);

    // 注册默认工具
    await this.registerDefaultTools();

    // 监听工具相关事件
    context.eventBus.on('tool:register', this.handleRegister.bind(this));
    context.eventBus.on('tool:execute', this.handleExecute.bind(this));
    context.eventBus.on('tool:search', this.handleSearch.bind(this));

    console.log('[ToolManager] Tool manager initialized');
  }

  async destroy(): Promise<void> {
    // 清理资源
    if (this.registry) {
      this.registry.clear();
    }
  }

  /**
   * 注册默认工具
   */
  private async registerDefaultTools(): Promise<void> {
    if (!this.registry) {
      return;
    }

    // 这里可以注册一些默认工具
    // 例如：文件操作、代码分析等
  }

  /**
   * 处理工具注册
   */
  private handleRegister(data: { tool: ToolDefinition }): void {
    if (!this.registry) {
      return;
    }

    try {
      this.registry.register(data.tool);
      console.log(`[ToolManager] Tool "${data.tool.name}" registered`);
    } catch (error: any) {
      console.error(`[ToolManager] Failed to register tool:`, error);
      if (this.context) {
        this.context.vscode.window.showErrorMessage(
          `工具注册失败: ${error.message}`
        );
      }
    }
  }

  /**
   * 处理工具执行
   */
  private async handleExecute(data: {
    toolName: string;
    params: Record<string, any>;
  }): Promise<void> {
    if (!this.executor || !this.context) {
      return;
    }

    try {
      const result = await this.executor.execute(data.toolName, data.params);

      if (result.success) {
        // 发送执行成功事件
        this.context.eventBus.emit('tool:execution:success', {
          toolName: data.toolName,
          result,
        });
      } else {
        // 显示错误消息
        this.context.vscode.window.showErrorMessage(
          `工具执行失败: ${result.error}`
        );
      }
    } catch (error: any) {
      console.error('[ToolManager] Tool execution failed:', error);
      this.context.vscode.window.showErrorMessage(
        `工具执行失败: ${error.message || 'Unknown error'}`
      );
    }
  }

  /**
   * 处理工具搜索
   */
  private handleSearch(data: { query: string }): void {
    if (!this.registry || !this.context) {
      return;
    }

    const results = this.registry.search(data.query);

    // 发送搜索结果事件
    this.context.eventBus.emit('tool:search:results', {
      query: data.query,
      results,
    });
  }

  /**
   * 获取工具注册表
   * @returns 工具注册表
   */
  getRegistry(): ToolRegistry | null {
    return this.registry;
  }

  /**
   * 获取工具执行器
   * @returns 工具执行器
   */
  getExecutor(): ToolExecutor | null {
    return this.executor;
  }
}

