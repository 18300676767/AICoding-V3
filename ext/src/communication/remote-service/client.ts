/**
 * Remote Service 客户端
 * 
 * 负责与 Remote Service 的 HTTP 和 WebSocket 通信
 */

import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import WebSocket from 'ws';
import { ModuleContext } from '../../core/types';
import { MessageSerializer } from '../message/serializer';
import { MessageValidator } from '../message/validator';
import { RequestMessage, ResponseMessage, MessageType, StreamMessage } from '../message/types';

/**
 * Remote Service 客户端配置
 */
export interface RemoteServiceConfig {
  /** 服务地址 */
  baseURL?: string;
  
  /** API 密钥 */
  apiKey?: string;
  
  /** 超时时间（毫秒） */
  timeout?: number;
  
  /** WebSocket 地址 */
  wsURL?: string;
  
  /** 是否启用 WebSocket */
  enableWebSocket?: boolean;
}

/**
 * 流式响应回调
 */
export type StreamCallback = (chunk: StreamMessage) => void;

/**
 * WebSocket 消息回调
 */
export type WebSocketMessageCallback = (message: any) => void;

/**
 * Remote Service 客户端类
 */
export class RemoteServiceClient {
  private config: RemoteServiceConfig;
  private httpClient: AxiosInstance;
  private serializer: MessageSerializer;
  private validator: MessageValidator;
  private vscode: typeof import('vscode');
  private ws: WebSocket | null = null;
  private wsReconnectTimer: NodeJS.Timeout | null = null;
  private wsMessageHandlers: Map<string, WebSocketMessageCallback[]> = new Map();
  private wsConnected: boolean = false;
  private wsReconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 10;
  private reconnectDelay: number = 5000;

  constructor(context: ModuleContext, config: RemoteServiceConfig = {}) {
    this.vscode = context.vscode;
    this.config = {
      baseURL: config.baseURL || 'http://localhost:8001',
      timeout: config.timeout || 60000, // 聊天请求可能需要更长时间
      wsURL: config.wsURL || 'ws://localhost:8001/ws',
      enableWebSocket: config.enableWebSocket ?? true,
      apiKey: config.apiKey,
    };

    this.serializer = new MessageSerializer();
    this.validator = new MessageValidator();

    // 创建 HTTP 客户端
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.config.apiKey) {
      headers['X-API-Key'] = this.config.apiKey;
      headers['Authorization'] = `Bearer ${this.config.apiKey}`;
    }

    this.httpClient = axios.create({
      baseURL: this.config.baseURL,
      timeout: this.config.timeout,
      headers,
    });

    // 初始化 WebSocket（如果启用）
    // 注意：WebSocket 连接需要 session_id，将在 Session 创建后连接
    // 这里不立即连接，等待 Session 管理器创建 Session 后再连接
  }

  /**
   * 健康检查
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await this.httpClient.get('/health');
      return response.data?.status === 'healthy';
    } catch (error) {
      console.error('[RemoteServiceClient] Health check failed:', error);
      return false;
    }
  }

  /**
   * 发送聊天请求（非流式）
   */
  async chat(
    message: string,
    options?: {
      workspaceRoot?: string;
      model?: string;
      temperature?: number;
      maxTokens?: number;
    }
  ): Promise<string> {
    const requestMessage: RequestMessage = {
      ...this.serializer.createBaseMessage(MessageType.CHAT_REQUEST),
      type: MessageType.CHAT_REQUEST,
      service: 'remote-service',
      endpoint: '/api/v1/chat',
      method: 'POST',
      data: {
        message,
        workspace_root: options?.workspaceRoot,
        model: options?.model || 'gpt-4',
        temperature: options?.temperature ?? 0.7,
        max_tokens: options?.maxTokens || 2000,
      },
    };

    const response = await this.sendRequest(requestMessage);
    return response.message || '';
  }

  /**
   * 发送聊天请求（流式）
   */
  async chatStream(
    message: string,
    callback: StreamCallback,
    options?: {
      workspaceRoot?: string;
      model?: string;
      temperature?: number;
      maxTokens?: number;
    }
  ): Promise<void> {
    console.log('[RemoteServiceClient] chatStream called with:', {
      message,
      options,
      baseURL: this.config.baseURL,
    });

    const requestData = {
      message,
      workspace_root: options?.workspaceRoot,
      model: options?.model || 'gpt-4',
      temperature: options?.temperature ?? 0.7,
      max_tokens: options?.maxTokens || 2000,
    };

    console.log('[RemoteServiceClient] Sending POST request to /api/v1/chat/stream with data:', requestData);

    try {
      const response = await this.httpClient.post(
        '/api/v1/chat/stream',
        requestData,
        {
          responseType: 'stream',
          timeout: this.config.timeout,
        }
      );

      console.log('[RemoteServiceClient] Received response, status:', response.status);

      // 处理 SSE 流 - 使用 Promise 等待流处理完成
      return new Promise<void>((resolve, reject) => {
        const stream = response.data;
        let buffer = '';
        let isResolved = false; // 防止重复 resolve/reject

        stream.on('data', (chunk: Buffer) => {
          buffer += chunk.toString('utf-8');
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.substring(6);
              if (data === '[DONE]') {
                callback({
                  ...this.serializer.createBaseMessage(MessageType.CHAT_STREAM),
                  type: MessageType.CHAT_STREAM,
                  content: '',
                  done: true,
                  isLast: true,
                });
                return;
              }

              try {
                const parsed = JSON.parse(data);
                callback({
                  ...this.serializer.createBaseMessage(MessageType.CHAT_STREAM),
                  type: MessageType.CHAT_STREAM,
                  content: parsed.content || '',
                  done: parsed.done || false,
                  isLast: parsed.done || false,
                });
              } catch (error) {
                console.error('[RemoteServiceClient] Failed to parse SSE data:', error);
              }
            }
          }
        });

        stream.on('end', () => {
          if (buffer.trim()) {
            // 处理剩余的缓冲区数据
            if (buffer.startsWith('data: ')) {
              const data = buffer.substring(6);
              if (data !== '[DONE]') {
                try {
                  const parsed = JSON.parse(data);
                  callback({
                    ...this.serializer.createBaseMessage(MessageType.CHAT_STREAM),
                    type: MessageType.CHAT_STREAM,
                    content: parsed.content || '',
                    done: parsed.done || false,
                    isLast: true,
                  });
                } catch (error) {
                  console.error('[RemoteServiceClient] Failed to parse final SSE data:', error);
                }
              }
            }
          }
          // 延迟一小段时间，确保所有回调都已执行
          console.log('[RemoteServiceClient] Stream ended, waiting for callbacks to complete');
          setTimeout(() => {
            if (!isResolved) {
              console.log('[RemoteServiceClient] Resolving promise after stream end');
              isResolved = true;
              resolve();
            }
          }, 50);
        });

        stream.on('error', (error: Error) => {
          console.error('[RemoteServiceClient] Stream error:', error);
          if (!isResolved) {
            isResolved = true;
            reject(error);
          }
        });
      });
    } catch (error: any) {
      console.error('[RemoteServiceClient] Chat stream failed:', error);
      // 确保错误被正确抛出，以便上层可以捕获
      throw error;
    }
  }

  /**
   * 连接 WebSocket
   */
  private connectWebSocket(sessionId?: string, userId?: string): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      // 构建 WebSocket URL
      const url = new URL(this.config.wsURL || 'ws://localhost:8001/ws');
      
      // 添加查询参数
      // session_id 是必需的
      if (!sessionId) {
        // 如果没有 sessionId，生成一个临时的
        sessionId = `temp_${Date.now()}`;
        console.warn('[RemoteServiceClient] No session_id provided, using temporary ID:', sessionId);
      }
      url.searchParams.set('session_id', sessionId);
      
      if (userId) {
        url.searchParams.set('user_id', userId);
      } else {
        url.searchParams.set('user_id', 'default_user');
      }
      
      // 如果有 API Key，添加到查询参数或头部
      if (this.config.apiKey) {
        // WebSocket 连接可以通过查询参数传递认证信息
        url.searchParams.set('api_key', this.config.apiKey);
      }

      console.log('[RemoteServiceClient] Connecting to WebSocket:', url.toString());

      // 创建 WebSocket 连接
      this.ws = new WebSocket(url.toString());

      // 连接成功
      this.ws.on('open', () => {
        console.log('[RemoteServiceClient] WebSocket connected');
        this.wsConnected = true;
        this.wsReconnectAttempts = 0;
        
        // 发送连接成功事件
        this.emitMessage('websocket:connected', {});
      });

      // 接收消息
      this.ws.on('message', (data: WebSocket.Data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleWebSocketMessage(message);
        } catch (error) {
          console.error('[RemoteServiceClient] Failed to parse WebSocket message:', error);
        }
      });

      // 连接错误
      this.ws.on('error', (error: Error) => {
        console.error('[RemoteServiceClient] WebSocket error:', error);
        this.wsConnected = false;
        this.scheduleReconnect(sessionId, userId);
      });

      // 连接关闭
      this.ws.on('close', (code: number, reason: Buffer) => {
        console.log('[RemoteServiceClient] WebSocket closed:', code, reason.toString());
        this.wsConnected = false;
        this.ws = null;
        
        // 如果不是正常关闭，安排重连
        if (code !== 1000) {
          this.scheduleReconnect(sessionId, userId);
        }
      });
    } catch (error) {
      console.error('[RemoteServiceClient] Failed to connect WebSocket:', error);
      this.wsConnected = false;
      this.scheduleReconnect(sessionId, userId);
    }
  }

  /**
   * 处理 WebSocket 消息
   */
  private handleWebSocketMessage(message: any): void {
    const { type } = message;

    // 触发特定类型的消息处理器
    const handlers = this.wsMessageHandlers.get(type) || [];
    handlers.forEach(handler => {
      try {
        handler(message);
      } catch (error) {
        console.error(`[RemoteServiceClient] Error in message handler for ${type}:`, error);
      }
    });

    // 触发通用消息处理器
    const allHandlers = this.wsMessageHandlers.get('*') || [];
    allHandlers.forEach(handler => {
      try {
        handler(message);
      } catch (error) {
        console.error('[RemoteServiceClient] Error in general message handler:', error);
      }
    });
  }

  /**
   * 注册 WebSocket 消息处理器
   */
  onMessage(type: string, callback: WebSocketMessageCallback): void {
    if (!this.wsMessageHandlers.has(type)) {
      this.wsMessageHandlers.set(type, []);
    }
    this.wsMessageHandlers.get(type)!.push(callback);
  }

  /**
   * 取消注册 WebSocket 消息处理器
   */
  offMessage(type: string, callback: WebSocketMessageCallback): void {
    const handlers = this.wsMessageHandlers.get(type);
    if (handlers) {
      const index = handlers.indexOf(callback);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    }
  }

  /**
   * 发送 WebSocket 消息
   */
  sendWebSocketMessage(type: string, data: any, sessionId?: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.warn('[RemoteServiceClient] WebSocket is not connected, cannot send message');
      return;
    }

    const message = {
      type,
      data,
      timestamp: new Date().toISOString(),
      session_id: sessionId,
    };

    try {
      this.ws.send(JSON.stringify(message));
    } catch (error) {
      console.error('[RemoteServiceClient] Failed to send WebSocket message:', error);
    }
  }

  /**
   * 触发消息事件（用于内部事件总线）
   */
  private emitMessage(event: string, data: any): void {
    // 这里可以集成到事件总线
    // 暂时使用 console.log
    console.log(`[RemoteServiceClient] Event: ${event}`, data);
  }

  /**
   * 安排重连
   */
  private scheduleReconnect(sessionId?: string, userId?: string): void {
    if (this.wsReconnectAttempts >= this.maxReconnectAttempts) {
      console.error('[RemoteServiceClient] Max reconnect attempts reached');
      return;
    }

    if (this.wsReconnectTimer) {
      clearTimeout(this.wsReconnectTimer);
    }

    this.wsReconnectAttempts++;
    const delay = this.reconnectDelay * this.wsReconnectAttempts; // 指数退避

    console.log(`[RemoteServiceClient] Scheduling reconnect in ${delay}ms (attempt ${this.wsReconnectAttempts}/${this.maxReconnectAttempts})`);

    this.wsReconnectTimer = setTimeout(() => {
      this.connectWebSocket(sessionId, userId);
    }, delay);
  }

  /**
   * 检查 WebSocket 连接状态
   */
  isWebSocketConnected(): boolean {
    return this.wsConnected && this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  /**
   * 手动连接 WebSocket（带会话信息）
   */
  connectWebSocketWithSession(sessionId: string, userId?: string): void {
    this.connectWebSocket(sessionId, userId);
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

  /**
   * 销毁客户端
   */
  destroy(): void {
    // 清理消息处理器
    this.wsMessageHandlers.clear();

    // 关闭 WebSocket 连接
    if (this.ws) {
      this.ws.close(1000, 'Client destroyed');
      this.ws = null;
    }

    // 清理重连定时器
    if (this.wsReconnectTimer) {
      clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }

    this.wsConnected = false;
    this.wsReconnectAttempts = 0;
  }
}

