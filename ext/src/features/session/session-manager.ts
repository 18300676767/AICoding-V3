/**
 * Session 管理器
 * 
 * 协调 Session 功能的所有组件
 */

import { IModule, ModuleContext } from '../../core/types';
import { SessionStateService } from './services/session-state-service';
import { SessionPersistenceService } from './services/session-persistence-service';
import { SessionMetadata } from './services/session-state-service';
import { RemoteServiceClient } from '../../communication/remote-service/client';
import { CommunicationManager } from '../../communication/manager';

/**
 * Session 管理器类
 */
export class SessionManager implements IModule {
  name = 'session-manager';
  version = '1.0.0';
  dependencies = [];

  private context: ModuleContext | null = null;
  private stateService: SessionStateService | null = null;
  private persistenceService: SessionPersistenceService | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 创建服务
    this.stateService = new SessionStateService(context);
    this.persistenceService = new SessionPersistenceService(context);

    // 注册服务
    context.injector.register('session-state-service', this.stateService);
    context.injector.register('session-persistence-service', this.persistenceService);

    // 加载持久化的 Session 数据
    await this.loadPersistedSessions();

    // 监听 Session 相关事件
    context.eventBus.on('session:create', this.handleCreate.bind(this));
    context.eventBus.on('session:activate', this.handleActivate.bind(this));
    context.eventBus.on('session:close', this.handleClose.bind(this));
    context.eventBus.on('session:delete', this.handleDelete.bind(this));
    context.eventBus.on('session:persistence:auto-save-request', this.handleAutoSave.bind(this));

    // 监听 WebSocket 消息（会话控制）
    context.eventBus.on('communication:websocket:message', (message) => {
      if (message.type === 'session-取消' || message.type === 'session-取消-确认') {
        this.handleWebSocketMessage(message);
      }
    });

    // 监听工作区变化，自动创建 Session
    context.vscode.workspace.onDidChangeWorkspaceFolders(() => {
      this.handleWorkspaceChange();
    });

    // 如果没有活跃 Session，创建一个默认 Session
    if (!this.stateService.getActiveSession()) {
      const workspaceRoot = context.vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      const sessionId = this.stateService.createSession('Default Session', workspaceRoot);
      // 发送 Session 创建事件
      context.eventBus.emit('session:create', { sessionId });
    }

    console.log('[SessionManager] Session manager initialized');
  }

  async destroy(): Promise<void> {
    // 保存 Session 数据
    if (this.stateService && this.persistenceService) {
      const sessions = this.stateService.getAllSessions();
      const activeSessionId = this.stateService.getActiveSession()?.id || null;
      await this.persistenceService.saveSessions(sessions, activeSessionId);
    }

    // 清理资源
    if (this.persistenceService) {
      this.persistenceService.dispose();
    }
  }

  /**
   * 处理 Session 创建
   */
  private async handleCreate(data: { name: string; workspaceRoot?: string }): Promise<void> {
    if (!this.stateService || !this.context) {
      return;
    }

    const sessionId = this.stateService.createSession(data.name, data.workspaceRoot);
    
    // 发送 Session 创建事件（包含 sessionId）
    if (this.context) {
      this.context.eventBus.emit('session:create', { sessionId });
    }
    
    // 自动保存
    await this.saveSessions();
  }

  /**
   * 处理 Session 激活
   */
  private async handleActivate(data: { sessionId: string }): Promise<void> {
    if (!this.stateService || !this.context) {
      return;
    }

    this.stateService.setActiveSession(data.sessionId);
    
    // 发送 Session 激活事件
    if (this.context) {
      this.context.eventBus.emit('session:activate', { sessionId: data.sessionId });
    }
    
    // 自动保存
    await this.saveSessions();
  }

  /**
   * 处理 Session 关闭
   */
  private async handleClose(data: { sessionId: string }): Promise<void> {
    if (!this.stateService) {
      return;
    }

    this.stateService.closeSession(data.sessionId);
    
    // 自动保存
    await this.saveSessions();
  }

  /**
   * 处理 Session 删除
   */
  private async handleDelete(data: { sessionId: string }): Promise<void> {
    if (!this.stateService) {
      return;
    }

    this.stateService.deleteSession(data.sessionId);
    
    // 自动保存
    await this.saveSessions();
  }

  /**
   * 处理自动保存请求
   */
  private async handleAutoSave(): Promise<void> {
    await this.saveSessions();
  }

  /**
   * 处理工作区变化
   */
  private handleWorkspaceChange(): void {
    if (!this.stateService || !this.context) {
      return;
    }

    const workspaceRoot = this.context.vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const activeSession = this.stateService.getActiveSession();

    if (activeSession) {
      // 更新活跃 Session 的工作区根目录
      this.stateService.updateSessionMetadata(activeSession.id, {
        workspaceRoot,
      });
    } else {
      // 如果没有活跃 Session，创建一个新的
      this.stateService.createSession('Default Session', workspaceRoot);
    }
  }

  /**
   * 加载持久化的 Session 数据
   */
  private async loadPersistedSessions(): Promise<void> {
    if (!this.stateService || !this.persistenceService) {
      return;
    }

    try {
      const { sessions, activeSessionId } = await this.persistenceService.loadSessions();

      // 恢复 Session
      for (const session of sessions) {
        this.stateService.updateSession(session);
      }

      // 恢复活跃 Session
      if (activeSessionId) {
        try {
          this.stateService.setActiveSession(activeSessionId);
        } catch (error) {
          console.warn('[SessionManager] Failed to restore active session:', error);
        }
      }
    } catch (error) {
      console.error('[SessionManager] Failed to load persisted sessions:', error);
    }
  }

  /**
   * 保存 Session 数据
   */
  private async saveSessions(): Promise<void> {
    if (!this.stateService || !this.persistenceService) {
      return;
    }

    const sessions = this.stateService.getAllSessions();
    const activeSessionId = this.stateService.getActiveSession()?.id || null;
    await this.persistenceService.saveSessions(sessions, activeSessionId);
  }

  /**
   * 获取 Session 状态服务
   * @returns Session 状态服务
   */
  getStateService(): SessionStateService | null {
    return this.stateService;
  }

  /**
   * 获取 Session 持久化服务
   * @returns Session 持久化服务
   */
  getPersistenceService(): SessionPersistenceService | null {
    return this.persistenceService;
  }

  /**
   * 处理 WebSocket 消息
   */
  private handleWebSocketMessage(message: any): void {
    if (!this.context || !this.stateService) {
      return;
    }

    try {
      const { type, data } = message;
      const { session_id } = data || {};

      if (!session_id) {
        console.warn('[SessionManager] Invalid WebSocket message format: missing session_id');
        return;
      }

      if (type === 'session-取消' || type === 'session-取消-确认') {
        // 关闭会话
        this.stateService.closeSession(session_id);
        
        // 发送到 UI
        this.context.eventBus.emit('ui:sidebar:message', {
          type: 'SESSION_CANCELLED',
          sessionId: session_id,
        });

        console.log(`[SessionManager] Session ${session_id} cancelled via WebSocket`);
      }
    } catch (error: any) {
      console.error('[SessionManager] Failed to handle WebSocket message:', error);
    }
  }
}

