/**
 * 聊天状态服务
 * 
 * 管理聊天状态，包括历史记录、当前状态等
 */

import { ModuleContext } from '../../../core/types';

/**
 * 聊天状态
 */
export interface ChatState {
  /** 状态：idle, processing, completed, error, cancelled */
  status: 'idle' | 'processing' | 'completed' | 'error' | 'cancelled';
  
  /** 当前消息 */
  message?: string;
  
  /** 错误信息 */
  error?: string;
  
  /** 最后更新时间 */
  lastUpdateTime?: number;
}

/**
 * 聊天历史项
 */
export interface ChatHistoryItem {
  /** 项目 ID */
  id: string;
  
  /** 聊天会话 ID */
  chatSectionId: string;
  
  /** 实体类型：USER 或 ASSISTANT */
  entity: 'USER' | 'ASSISTANT';
  
  /** Markdown 文本 */
  markdownText: string;
  
  /** 时间戳 */
  timestamp: number;
  
  /** 工作区变更（如果有） */
  workspaceChange?: any;
}

/**
 * 聊天状态服务类
 */
export class ChatStateService {
  private states: Map<string, ChatState> = new Map();
  private histories: Map<string, ChatHistoryItem[]> = new Map();
  private context: ModuleContext;

  constructor(context: ModuleContext) {
    this.context = context;

    // 定期清理过期状态
    setInterval(() => {
      this.cleanupExpiredStates();
    }, 5 * 60 * 1000); // 每5分钟清理一次
  }

  /**
   * 设置聊天状态
   * @param chatSectionId 聊天会话 ID
   * @param state 状态对象
   */
  setChatState(chatSectionId: string, state: Partial<ChatState>): void {
    const currentState = this.states.get(chatSectionId) || {
      status: 'idle',
      lastUpdateTime: Date.now(),
    };

    const newState: ChatState = {
      ...currentState,
      ...state,
      lastUpdateTime: Date.now(),
    };

    this.states.set(chatSectionId, newState);

    // 发送状态更新事件
    this.context.eventBus.emit('chat:state:update', {
      chatSectionId,
      state: newState,
    });
  }

  /**
   * 获取聊天状态
   * @param chatSectionId 聊天会话 ID
   * @returns 状态对象
   */
  getChatState(chatSectionId: string): ChatState | undefined {
    return this.states.get(chatSectionId);
  }

  /**
   * 添加历史记录项
   * @param chatSectionId 聊天会话 ID
   * @param item 历史记录项
   */
  addHistoryItem(chatSectionId: string, item: ChatHistoryItem): void {
    let history = this.histories.get(chatSectionId);
    if (!history) {
      history = [];
      this.histories.set(chatSectionId, history);
    }

    history.push(item);

    // 发送历史更新事件
    this.context.eventBus.emit('chat:history:update', {
      chatSectionId,
      history: [...history],
    });
  }

  /**
   * 更新历史记录项
   * @param chatSectionId 聊天会话 ID
   * @param itemId 项目 ID
   * @param updates 更新内容
   */
  updateHistoryItem(
    chatSectionId: string,
    itemId: string,
    updates: Partial<ChatHistoryItem>
  ): void {
    const history = this.histories.get(chatSectionId);
    if (!history) {
      return;
    }

    const item = history.find(h => h.id === itemId);
    if (item) {
      Object.assign(item, updates);

      // 发送历史更新事件
      this.context.eventBus.emit('chat:history:update', {
        chatSectionId,
        history: [...history],
      });
    }
  }

  /**
   * 获取历史记录
   * @param chatSectionId 聊天会话 ID
   * @returns 历史记录数组
   */
  getHistory(chatSectionId: string): ChatHistoryItem[] {
    return this.histories.get(chatSectionId) || [];
  }

  /**
   * 清除历史记录
   * @param chatSectionId 聊天会话 ID
   */
  clearHistory(chatSectionId: string): void {
    this.histories.delete(chatSectionId);
    this.states.delete(chatSectionId);

    // 发送历史清除事件
    this.context.eventBus.emit('chat:history:cleared', {
      chatSectionId,
    });
  }

  /**
   * 清理过期的状态（超过24小时未更新）
   */
  private cleanupExpiredStates(): void {
    const now = Date.now();
    const expireTime = 24 * 60 * 60 * 1000; // 24小时

    for (const [chatSectionId, state] of this.states.entries()) {
      if (state.lastUpdateTime && now - state.lastUpdateTime > expireTime) {
        this.states.delete(chatSectionId);
        this.histories.delete(chatSectionId);
      }
    }
  }
}

