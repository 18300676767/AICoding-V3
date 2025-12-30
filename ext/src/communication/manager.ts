/**
 * 通信管理器
 * 
 * 统一管理 Local Service 和 Remote Service 客户端
 */

import { IModule, ModuleContext } from '../core/types';
import { LocalServiceClient, LocalServiceConfig } from './local-service/client';
import { RemoteServiceClient, RemoteServiceConfig } from './remote-service/client';

/**
 * 通信管理器类
 */
export class CommunicationManager implements IModule {
  name = 'communication-manager';
  version = '1.0.0';

  private context: ModuleContext | null = null;
  private localServiceClient: LocalServiceClient | null = null;
  private remoteServiceClient: RemoteServiceClient | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 读取配置
    const config = context.vscode.workspace.getConfiguration('aicoding');

    // 创建 Local Service 客户端
    const localConfig: LocalServiceConfig = {
      baseURL: config.get('localService.url', 'http://localhost:3001'),
      timeout: config.get('localService.timeout', 30000),
      enableWebSocket: config.get('localService.enableWebSocket', false),
    };

    this.localServiceClient = new LocalServiceClient(context, localConfig);

    // 创建 Remote Service 客户端
    const remoteConfig: RemoteServiceConfig = {
      baseURL: config.get('remoteService.url', 'http://localhost:8001'),
      apiKey: config.get('remoteService.apiKey'),
      timeout: config.get('remoteService.timeout', 60000),
      wsURL: config.get('remoteService.wsURL', 'ws://localhost:8001/ws'),
      enableWebSocket: config.get('remoteService.enableWebSocket', true),
    };

    this.remoteServiceClient = new RemoteServiceClient(context, remoteConfig);

    // 注册到依赖注入容器
    context.injector.register('local-service-client', this.localServiceClient);
    context.injector.register('remote-service-client', this.remoteServiceClient);

    // 设置 WebSocket 消息路由
    this.setupWebSocketRouting();

    // 检查服务连接
    this.checkConnections();

    // 监听 Session 创建事件，自动连接 WebSocket
    context.eventBus.on('session:create', (data: { sessionId: string }) => {
      if (this.remoteServiceClient && remoteConfig.enableWebSocket) {
        // 延迟连接，确保 Session 已完全创建
        setTimeout(() => {
          this.connectWebSocket(data.sessionId);
        }, 100);
      }
    });

    // 监听 Session 激活事件，重新连接 WebSocket
    context.eventBus.on('session:activate', (data: { sessionId: string }) => {
      if (this.remoteServiceClient && remoteConfig.enableWebSocket) {
        this.connectWebSocket(data.sessionId);
      }
    });

    // 监听配置变化
    context.vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('aicoding.localService') || 
          e.affectsConfiguration('aicoding.remoteService')) {
        this.reinitializeClients();
      }
    });
  }

  /**
   * 设置 WebSocket 消息路由
   */
  private setupWebSocketRouting(): void {
    if (!this.remoteServiceClient || !this.context) {
      return;
    }

    // 注册 WebSocket 消息处理器，将消息路由到事件总线
    this.remoteServiceClient.onMessage('*', (message: any) => {
      // 转发所有 WebSocket 消息到事件总线
      this.context!.eventBus.emit('communication:websocket:message', message);
    });
  }

  /**
   * 连接 WebSocket（带会话信息）
   */
  connectWebSocket(sessionId: string, userId?: string): void {
    if (this.remoteServiceClient) {
      this.remoteServiceClient.connectWebSocketWithSession(sessionId, userId);
    }
  }

  /**
   * 发送 WebSocket 消息
   */
  sendWebSocketMessage(type: string, data: any, sessionId?: string): void {
    if (this.remoteServiceClient) {
      this.remoteServiceClient.sendWebSocketMessage(type, data, sessionId);
    }
  }

  /**
   * 检查 WebSocket 连接状态
   */
  isWebSocketConnected(): boolean {
    return this.remoteServiceClient?.isWebSocketConnected() || false;
  }

  async destroy(): Promise<void> {
    // 清理资源
    if (this.localServiceClient) {
      // LocalServiceClient 没有 destroy 方法，暂时不处理
    }

    if (this.remoteServiceClient) {
      this.remoteServiceClient.destroy();
    }
  }

  /**
   * 获取 Local Service 客户端
   */
  getLocalServiceClient(): LocalServiceClient {
    if (!this.localServiceClient) {
      throw new Error('Local Service client not initialized');
    }
    return this.localServiceClient;
  }

  /**
   * 获取 Remote Service 客户端
   */
  getRemoteServiceClient(): RemoteServiceClient {
    if (!this.remoteServiceClient) {
      throw new Error('Remote Service client not initialized');
    }
    return this.remoteServiceClient;
  }

  /**
   * 检查服务连接
   */
  private async checkConnections(): Promise<void> {
    if (!this.context) {
      return;
    }

    // 检查 Local Service
    const localHealthy = await this.localServiceClient?.healthCheck() || false;
    if (!localHealthy) {
      console.warn('[CommunicationManager] Local Service is not available');
      this.context.eventBus.emit('communication:local-service:unavailable');
    } else {
      console.log('[CommunicationManager] Local Service is healthy');
      this.context.eventBus.emit('communication:local-service:available');
    }

    // 检查 Remote Service
    const remoteHealthy = await this.remoteServiceClient?.healthCheck() || false;
    if (!remoteHealthy) {
      console.warn('[CommunicationManager] Remote Service is not available');
      this.context.eventBus.emit('communication:remote-service:unavailable');
    } else {
      console.log('[CommunicationManager] Remote Service is healthy');
      this.context.eventBus.emit('communication:remote-service:available');
    }
  }

  /**
   * 重新初始化客户端
   */
  private async reinitializeClients(): Promise<void> {
    if (!this.context) {
      return;
    }

    // 销毁现有客户端
    if (this.remoteServiceClient) {
      this.remoteServiceClient.destroy();
    }

    // 重新初始化
    await this.init(this.context);
  }
}

