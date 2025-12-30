/**
 * Session 状态服务
 * 
 * 管理 Session 状态，包括会话信息、元数据等
 */

import { ModuleContext } from '../../../core/types';
import * as vscode from 'vscode';

/**
 * Session 状态枚举
 */
export enum SessionStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  CLOSED = 'closed',
}

/**
 * Session 元数据
 */
export interface SessionMetadata {
  /** Session ID */
  id: string;
  
  /** Session 名称 */
  name: string;
  
  /** Session 状态 */
  status: SessionStatus;
  
  /** 创建时间 */
  createdAt: string;
  
  /** 最后活动时间 */
  lastActiveAt: string;
  
  /** 关联的聊天会话 ID */
  chatSectionId?: string;
  
  /** 工作区根目录 */
  workspaceRoot?: string;
  
  /** 自定义元数据 */
  metadata?: Record<string, any>;
}

/**
 * Session 状态服务类
 */
export class SessionStateService {
  private sessions: Map<string, SessionMetadata> = new Map();
  private activeSessionId: string | null = null;
  private context: ModuleContext;

  constructor(context: ModuleContext) {
    this.context = context;

    // 定期清理非活跃 Session（超过24小时）
    setInterval(() => {
      this.cleanupInactiveSessions();
    }, 60 * 60 * 1000); // 每小时清理一次
  }

  /**
   * 创建新 Session
   * @param name Session 名称
   * @param workspaceRoot 工作区根目录
   * @returns Session ID
   */
  createSession(name: string, workspaceRoot?: string): string {
    const sessionId = this.generateSessionId();
    const now = new Date().toISOString();

    const session: SessionMetadata = {
      id: sessionId,
      name,
      status: SessionStatus.ACTIVE,
      createdAt: now,
      lastActiveAt: now,
      workspaceRoot,
    };

    this.sessions.set(sessionId, session);
    this.activeSessionId = sessionId;

    // 发送 Session 创建事件
    this.context.eventBus.emit('session:created', {
      sessionId,
      session,
    });

    return sessionId;
  }

  /**
   * 获取 Session
   * @param sessionId Session ID
   * @returns Session 元数据
   */
  getSession(sessionId: string): SessionMetadata | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * 获取所有 Session
   * @returns Session 列表
   */
  getAllSessions(): SessionMetadata[] {
    return Array.from(this.sessions.values());
  }

  /**
   * 获取活跃 Session
   * @returns 活跃 Session 元数据
   */
  getActiveSession(): SessionMetadata | undefined {
    if (!this.activeSessionId) {
      return undefined;
    }
    return this.sessions.get(this.activeSessionId);
  }

  /**
   * 设置活跃 Session
   * @param sessionId Session ID
   */
  setActiveSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    // 更新之前活跃 Session 的状态
    if (this.activeSessionId && this.activeSessionId !== sessionId) {
      const previousSession = this.sessions.get(this.activeSessionId);
      if (previousSession) {
        previousSession.status = SessionStatus.INACTIVE;
        this.updateSession(previousSession);
      }
    }

    // 设置新的活跃 Session
    this.activeSessionId = sessionId;
    session.status = SessionStatus.ACTIVE;
    session.lastActiveAt = new Date().toISOString();
    this.updateSession(session);

    // 发送 Session 激活事件
    this.context.eventBus.emit('session:activated', {
      sessionId,
      session,
    });
  }

  /**
   * 更新 Session
   * @param session Session 元数据
   */
  updateSession(session: SessionMetadata): void {
    session.lastActiveAt = new Date().toISOString();
    this.sessions.set(session.id, session);

    // 发送 Session 更新事件
    this.context.eventBus.emit('session:updated', {
      sessionId: session.id,
      session,
    });
  }

  /**
   * 更新 Session 元数据
   * @param sessionId Session ID
   * @param updates 更新内容
   */
  updateSessionMetadata(
    sessionId: string,
    updates: Partial<SessionMetadata>
  ): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    Object.assign(session, updates);
    this.updateSession(session);
  }

  /**
   * 关闭 Session
   * @param sessionId Session ID
   */
  closeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return;
    }

    session.status = SessionStatus.CLOSED;
    this.updateSession(session);

    // 如果关闭的是活跃 Session，清除活跃 Session
    if (this.activeSessionId === sessionId) {
      this.activeSessionId = null;
    }

    // 发送 Session 关闭事件
    this.context.eventBus.emit('session:closed', {
      sessionId,
      session,
    });
  }

  /**
   * 删除 Session
   * @param sessionId Session ID
   */
  deleteSession(sessionId: string): void {
    this.sessions.delete(sessionId);

    // 如果删除的是活跃 Session，清除活跃 Session
    if (this.activeSessionId === sessionId) {
      this.activeSessionId = null;
    }

    // 发送 Session 删除事件
    this.context.eventBus.emit('session:deleted', {
      sessionId,
    });
  }

  /**
   * 生成 Session ID
   * @returns Session ID
   */
  private generateSessionId(): string {
    return `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 清理非活跃 Session（超过24小时未活动）
   */
  private cleanupInactiveSessions(): void {
    const now = Date.now();
    const expireTime = 24 * 60 * 60 * 1000; // 24小时

    for (const [sessionId, session] of this.sessions.entries()) {
      // 跳过活跃 Session
      if (session.status === SessionStatus.ACTIVE) {
        continue;
      }

      const lastActiveTime = new Date(session.lastActiveAt).getTime();
      if (now - lastActiveTime > expireTime) {
        this.sessions.delete(sessionId);
      }
    }
  }
}

