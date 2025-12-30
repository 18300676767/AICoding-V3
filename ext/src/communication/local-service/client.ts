/**
 * Local Service 客户端
 * 
 * 负责与 Local Service 的 HTTP 和 WebSocket 通信
 */

import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { ModuleContext } from '../../core/types';
import { MessageSerializer } from '../message/serializer';
import { MessageValidator } from '../message/validator';
import { RequestMessage, ResponseMessage, MessageType } from '../message/types';

/**
 * Local Service 客户端配置
 */
export interface LocalServiceConfig {
  /** 服务地址 */
  baseURL?: string;
  
  /** 超时时间（毫秒） */
  timeout?: number;
  
  /** 是否启用 WebSocket */
  enableWebSocket?: boolean;
}

/**
 * Local Service 客户端类
 */
export class LocalServiceClient {
  private config: LocalServiceConfig;
  private httpClient: AxiosInstance;
  private serializer: MessageSerializer;
  private validator: MessageValidator;
  private vscode: typeof import('vscode');

  constructor(context: ModuleContext, config: LocalServiceConfig = {}) {
    this.vscode = context.vscode;
    this.config = {
      baseURL: config.baseURL || 'http://localhost:3001',
      timeout: config.timeout || 30000,
      enableWebSocket: config.enableWebSocket ?? false,
    };

    this.serializer = new MessageSerializer();
    this.validator = new MessageValidator();

    // 创建 HTTP 客户端
    this.httpClient = axios.create({
      baseURL: this.config.baseURL,
      timeout: this.config.timeout,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * 健康检查
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await this.httpClient.get('/health');
      return response.data?.status === 'healthy';
    } catch (error) {
      console.error('[LocalServiceClient] Health check failed:', error);
      return false;
    }
  }

  /**
   * 执行工具
   */
  async executeTool(
    toolName: string,
    parameters: Record<string, any>,
    context?: Record<string, any>
  ): Promise<any> {
    const message: RequestMessage = {
      ...this.serializer.createBaseMessage(MessageType.TOOL_EXECUTE),
      type: MessageType.TOOL_EXECUTE,
      service: 'local-service',
      endpoint: '/tools/execute',
      method: 'POST',
      data: {
        tool_name: toolName,
        parameters,
        context,
      },
    };

    return this.sendRequest(message);
  }

  /**
   * 列出所有工具
   */
  async listTools(): Promise<any[]> {
    const message: RequestMessage = {
      ...this.serializer.createBaseMessage(MessageType.REQUEST),
      type: MessageType.REQUEST,
      service: 'local-service',
      endpoint: '/tools/list',
      method: 'GET',
      data: {},
    };

    const response = await this.sendRequest(message);
    return response?.tools || [];
  }

  /**
   * 读取文件
   */
  async readFile(filePath: string): Promise<string> {
    return this.executeTool('read_file', { file_path: filePath });
  }

  /**
   * 写入文件
   */
  async writeFile(filePath: string, content: string): Promise<void> {
    return this.executeTool('write_file', {
      file_path: filePath,
      content,
    });
  }

  /**
   * 列出文件
   */
  async listFiles(directory: string, pattern?: string): Promise<string[]> {
    return this.executeTool('list_files', {
      directory,
      pattern,
    });
  }

  /**
   * 预览 Diff
   */
  async previewDiff(changes: Array<{
    op: 'create' | 'modify' | 'delete' | 'mkdirs';
    path: string;
    content?: string;
    patch?: string;
  }>): Promise<any> {
    const message: RequestMessage = {
      ...this.serializer.createBaseMessage(MessageType.REQUEST),
      type: MessageType.REQUEST,
      service: 'local-service',
      endpoint: '/diff/preview',
      method: 'POST',
      data: { changes },
    };

    return this.sendRequest(message);
  }

  /**
   * 应用 Diff
   */
  async applyDiff(changes: Array<{
    op: 'create' | 'modify' | 'delete' | 'mkdirs';
    path: string;
    content?: string;
    patch?: string;
  }>): Promise<any> {
    const message: RequestMessage = {
      ...this.serializer.createBaseMessage(MessageType.REQUEST),
      type: MessageType.REQUEST,
      service: 'local-service',
      endpoint: '/diff/apply',
      method: 'POST',
      data: { changes },
    };

    return this.sendRequest(message);
  }

  /**
   * 获取项目信息
   */
  async getProjectInfo(workspaceRoot: string, maxDepth?: number): Promise<any> {
    try {
      const params: any = { workspace_root: workspaceRoot };
      if (maxDepth !== undefined) {
        params.max_depth = maxDepth;
      }
      
      console.log('[LocalServiceClient] getProjectInfo - Request params:', params);
      console.log('[LocalServiceClient] getProjectInfo - Full URL will be:', `${this.config.baseURL}/api/v1/project/info?workspace_root=${encodeURIComponent(workspaceRoot)}${maxDepth !== undefined ? `&max_depth=${maxDepth}` : ''}`);
      
      const response = await this.httpClient.get('/api/v1/project/info', { params });
      return response.data;
    } catch (error) {
      console.error('[LocalServiceClient] Failed to get project info:', error);
      throw error;
    }
  }

  /**
   * 解析项目 AST
   */
  async parseProjectAST(workspaceRoot: string, maxFiles?: number): Promise<any> {
    try {
      const params: any = { workspace_root: workspaceRoot };
      if (maxFiles !== undefined) {
        params.max_files = maxFiles;
      }
      
      console.log('[LocalServiceClient] parseProjectAST - Request params:', params);
      console.log('[LocalServiceClient] parseProjectAST - Full URL will be:', `${this.config.baseURL}/api/v1/ast/parse-project?workspace_root=${encodeURIComponent(workspaceRoot)}${maxFiles !== undefined ? `&max_files=${maxFiles}` : ''}`);
      
      const response = await this.httpClient.post('/api/v1/ast/parse-project', null, { params });
      return response.data;
    } catch (error) {
      console.error('[LocalServiceClient] Failed to parse project AST:', error);
      throw error;
    }
  }

  /**
   * 通知文件变化
   */
  async notifyFileChange(
    filePath: string,
    changeType: 'created' | 'modified' | 'deleted',
    parseAST: boolean = true,
    upload: boolean = true
  ): Promise<any> {
    try {
      const response = await this.httpClient.post('/api/v1/file-change/notify', {
        file_path: filePath,
        change_type: changeType,
      }, {
        params: {
          parse_ast: parseAST,
          upload: upload,
        },
      });
      
      console.log('[LocalServiceClient] File change notified:', { filePath, changeType, result: response.data });
      return response.data;
    } catch (error) {
      console.error('[LocalServiceClient] Failed to notify file change:', error);
      // 不抛出异常，文件变化通知失败不应该影响主流程
      return null;
    }
  }

  /**
   * 发送请求
   */
  private async sendRequest(message: RequestMessage): Promise<any> {
    // 验证消息
    const validation = this.validator.validate(message);
    if (!validation.valid) {
      throw new Error(`Invalid message: ${validation.errors?.join(', ')}`);
    }

    try {
      const config: AxiosRequestConfig = {
        method: message.method || 'POST',
        url: message.endpoint,
        data: message.method !== 'GET' ? message.data : undefined,
        params: message.method === 'GET' ? message.data : undefined,
      };

      const response = await this.httpClient.request(config);

      // 构建响应消息
      const responseMessage: ResponseMessage = {
        ...this.serializer.createBaseMessage(MessageType.RESPONSE, response.data, message.traceId),
        type: MessageType.RESPONSE,
        success: true,
        data: response.data,
      };

      return responseMessage.data;
    } catch (error: any) {
      // 构建错误响应
      const errorMessage: ResponseMessage = {
        ...this.serializer.createBaseMessage(MessageType.ERROR, null, message.traceId),
        type: MessageType.ERROR,
        success: false,
        error: {
          code: error.response?.status?.toString() || 'UNKNOWN_ERROR',
          message: error.message || 'Request failed',
          details: error.response?.data,
        },
        data: null,
      };

      throw errorMessage;
    }
  }
}

