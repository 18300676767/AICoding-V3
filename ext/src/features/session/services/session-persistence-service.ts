/**
 * Session 持久化服务
 * 
 * 负责 Session 数据的持久化存储和恢复
 */

import { ModuleContext } from '../../../core/types';
import { SessionMetadata } from './session-state-service';
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

/**
 * Session 持久化数据
 */
interface SessionPersistenceData {
  sessions: SessionMetadata[];
  activeSessionId: string | null;
  lastSavedAt: string;
}

/**
 * Session 持久化服务类
 */
export class SessionPersistenceService {
  private context: ModuleContext;
  private vscode: typeof vscode;
  private storagePath: string | null = null;
  private autoSaveInterval: NodeJS.Timeout | null = null;

  constructor(context: ModuleContext) {
    this.context = context;
    this.vscode = context.vscode;

    // 获取存储路径
    if (context.extensionContext) {
      this.storagePath = path.join(
        context.extensionContext.globalStorageUri.fsPath,
        'sessions.json'
      );
    }

    // 设置自动保存（每5分钟）
    this.autoSaveInterval = setInterval(() => {
      this.autoSave();
    }, 5 * 60 * 1000);
  }

  /**
   * 保存 Session 数据
   * @param sessions Session 列表
   * @param activeSessionId 活跃 Session ID
   */
  async saveSessions(
    sessions: SessionMetadata[],
    activeSessionId: string | null
  ): Promise<void> {
    if (!this.storagePath) {
      console.warn('[SessionPersistenceService] Storage path not available');
      return;
    }

    try {
      // 确保目录存在
      const dir = path.dirname(this.storagePath);
      await fs.promises.mkdir(dir, { recursive: true });

      // 准备数据
      const data: SessionPersistenceData = {
        sessions,
        activeSessionId,
        lastSavedAt: new Date().toISOString(),
      };

      // 保存到文件
      await fs.promises.writeFile(
        this.storagePath,
        JSON.stringify(data, null, 2),
        'utf-8'
      );

      // 发送保存成功事件
      this.context.eventBus.emit('session:persistence:saved', {
        sessionCount: sessions.length,
      });
    } catch (error) {
      console.error('[SessionPersistenceService] Failed to save sessions:', error);
      this.context.eventBus.emit('session:persistence:error', {
        operation: 'save',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * 加载 Session 数据
   * @returns Session 数据和活跃 Session ID
   */
  async loadSessions(): Promise<{
    sessions: SessionMetadata[];
    activeSessionId: string | null;
  }> {
    if (!this.storagePath) {
      return { sessions: [], activeSessionId: null };
    }

    try {
      // 检查文件是否存在
      if (!fs.existsSync(this.storagePath)) {
        return { sessions: [], activeSessionId: null };
      }

      // 读取文件
      const content = await fs.promises.readFile(this.storagePath, 'utf-8');
      const data: SessionPersistenceData = JSON.parse(content);

      // 验证数据格式
      if (!data.sessions || !Array.isArray(data.sessions)) {
        console.warn('[SessionPersistenceService] Invalid session data format');
        return { sessions: [], activeSessionId: null };
      }

      // 发送加载成功事件
      this.context.eventBus.emit('session:persistence:loaded', {
        sessionCount: data.sessions.length,
      });

      return {
        sessions: data.sessions,
        activeSessionId: data.activeSessionId || null,
      };
    } catch (error) {
      console.error('[SessionPersistenceService] Failed to load sessions:', error);
      this.context.eventBus.emit('session:persistence:error', {
        operation: 'load',
        error: error instanceof Error ? error.message : String(error),
      });

      return { sessions: [], activeSessionId: null };
    }
  }

  /**
   * 删除持久化数据
   */
  async deletePersistedData(): Promise<void> {
    if (!this.storagePath) {
      return;
    }

    try {
      if (fs.existsSync(this.storagePath)) {
        await fs.promises.unlink(this.storagePath);
      }

      // 发送删除成功事件
      this.context.eventBus.emit('session:persistence:deleted');
    } catch (error) {
      console.error('[SessionPersistenceService] Failed to delete persisted data:', error);
    }
  }

  /**
   * 自动保存（由定时器调用）
   */
  private async autoSave(): Promise<void> {
    // 通过事件总线获取当前 Session 数据
    // 这里需要 SessionStateService 支持获取所有数据
    this.context.eventBus.emit('session:persistence:auto-save-request');
  }

  /**
   * 清理资源
   */
  dispose(): void {
    if (this.autoSaveInterval) {
      clearInterval(this.autoSaveInterval);
      this.autoSaveInterval = null;
    }
  }
}

