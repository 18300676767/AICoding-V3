/**
 * 工具执行器
 * 
 * 执行各种类型的工具
 */

import { ModuleContext } from '../../../core/types';
import { ToolDefinition, ToolArchitecture } from './tool-registry';
import { LocalServiceClient } from '../../../communication/local-service/client';
import { RemoteServiceClient } from '../../../communication/remote-service/client';

/**
 * 工具执行结果
 */
export interface ToolExecutionResult {
  /** 是否成功 */
  success: boolean;
  
  /** 执行结果数据 */
  data?: any;
  
  /** 错误信息 */
  error?: string;
  
  /** 执行时间（毫秒） */
  duration: number;
  
  /** 工具名称 */
  toolName: string;
}

/**
 * 工具执行器类
 */
export class ToolExecutor {
  private context: ModuleContext;
  private localServiceClient: LocalServiceClient | null = null;
  private remoteServiceClient: RemoteServiceClient | null = null;

  constructor(context: ModuleContext) {
    this.context = context;

    // 获取服务客户端
    try {
      this.localServiceClient = context.injector.get<LocalServiceClient>(
        'local-service-client'
      );
    } catch (error) {
      console.warn('[ToolExecutor] Local Service client not available');
    }

    try {
      this.remoteServiceClient = context.injector.get<RemoteServiceClient>(
        'remote-service-client'
      );
    } catch (error) {
      console.warn('[ToolExecutor] Remote Service client not available');
    }
  }

  /**
   * 执行工具
   * @param toolName 工具名称
   * @param params 工具参数
   * @returns 执行结果
   */
  async execute(
    toolName: string,
    params: Record<string, any>
  ): Promise<ToolExecutionResult> {
    const startTime = Date.now();

    try {
      // 通过事件总线获取工具定义
      let tool: ToolDefinition | undefined;
      
      // 尝试从注册表获取
      try {
        const registry = this.context.injector.get<any>('tool-registry');
        if (registry && typeof registry.get === 'function') {
          tool = registry.get(toolName);
        }
      } catch (error) {
        // 注册表不可用，继续
      }

      if (!tool) {
        throw new Error(`Tool "${toolName}" not found`);
      }

      // 验证参数
      this.validateParams(tool, params);

      // 根据架构类型执行
      let result: any;

      switch (tool.architecture) {
        case ToolArchitecture.LOCAL:
          result = await this.executeLocalTool(tool, params);
          break;

        case ToolArchitecture.REMOTE:
          result = await this.executeRemoteTool(tool, params);
          break;

        case ToolArchitecture.HYBRID:
          result = await this.executeHybridTool(tool, params);
          break;

        default:
          throw new Error(`Unsupported tool architecture: ${tool.architecture}`);
      }

      const duration = Date.now() - startTime;

      // 发送执行成功事件
      this.context.eventBus.emit('tool:executed', {
        toolName,
        params,
        result,
        duration,
      });

      return {
        success: true,
        data: result,
        duration,
        toolName,
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;

      // 发送执行失败事件
      this.context.eventBus.emit('tool:execution:error', {
        toolName,
        params,
        error: error.message || String(error),
        duration,
      });

      return {
        success: false,
        error: error.message || String(error),
        duration,
        toolName,
      };
    }
  }

  /**
   * 执行本地工具
   */
  private async executeLocalTool(
    tool: ToolDefinition,
    params: Record<string, any>
  ): Promise<any> {
    if (tool.handler) {
      // 使用本地处理函数
      return await tool.handler(params);
    }

    // 使用 Local Service
    if (!this.localServiceClient) {
      throw new Error('Local Service client not available');
    }

    return await this.localServiceClient.executeTool(tool.name, params);
  }

  /**
   * 执行远程工具
   */
  private async executeRemoteTool(
    tool: ToolDefinition,
    params: Record<string, any>
  ): Promise<any> {
    if (!this.remoteServiceClient) {
      throw new Error('Remote Service client not available');
    }

    // TODO: Remote Service 工具执行功能待实现
    // 目前远程工具通过 Local Service 执行
    throw new Error(`Remote tool execution not yet implemented. Tool: ${tool.name}`);
  }

  /**
   * 执行混合工具
   */
  private async executeHybridTool(
    tool: ToolDefinition,
    params: Record<string, any>
  ): Promise<any> {
    // 混合工具：先尝试本地，失败则使用远程
    try {
      return await this.executeLocalTool(tool, params);
    } catch (localError) {
      console.warn(
        `[ToolExecutor] Local execution failed for ${tool.name}, trying remote:`,
        localError
      );
      return await this.executeRemoteTool(tool, params);
    }
  }

  /**
   * 验证工具参数
   */
  private validateParams(
    tool: ToolDefinition,
    params: Record<string, any>
  ): void {
    // 这里可以实现更复杂的参数验证逻辑
    // 基于 JSON Schema 验证参数
    const schema = tool.parameters;

    if (!schema || typeof schema !== 'object') {
      return; // 如果没有参数定义，跳过验证
    }

    // 简单的必需参数检查
    if (schema.required && Array.isArray(schema.required)) {
      for (const requiredParam of schema.required) {
        if (!(requiredParam in params)) {
          throw new Error(`Required parameter "${requiredParam}" is missing`);
        }
      }
    }
  }
}

