/**
 * 聊天流式事件处理器
 * 
 * 负责处理聊天流式事件，将事件转换为Webview消息
 * 职责：事件监听、状态管理、消息格式化、Webview通信
 */

import { ModuleContext } from '../../core/types';
import { ChatStateService } from '../../features/chat/services/chat-state-service';
import { ChatHistoryFormatter } from '../formatters/chat-history-formatter';

/**
 * 流式状态
 */
interface StreamState {
  userMessage: string;
  assistantContent: string;
}

/**
 * Webview消息发送器接口（解耦WebviewProvider）
 */
export interface IWebviewMessageSender {
  postMessage(message: any): void;
}

/**
 * 聊天流式事件处理器
 */
export class ChatStreamEventHandler {
  private streamStates: Map<string, StreamState> = new Map();
  private chatStateService: ChatStateService | null = null;
  private historyFormatter: ChatHistoryFormatter;
  private messageSender: IWebviewMessageSender | null = null;

  constructor(private context: ModuleContext) {
    this.historyFormatter = new ChatHistoryFormatter();
    
    // 延迟获取依赖，避免循环依赖
    try {
      this.chatStateService = context.injector?.get<ChatStateService>('chat-state-service') || null;
    } catch (error) {
      console.warn('[ChatStreamEventHandler] ChatStateService not available:', error);
    }
  }

  /**
   * 初始化事件监听器
   */
  init(messageSender: IWebviewMessageSender): void {
    this.messageSender = messageSender;
    this.registerEventListeners();
  }

  /**
   * 注册事件监听器
   */
  private registerEventListeners(): void {
    // 监听流式开始事件
    this.context.eventBus.on('chat:stream:start', (data: { chatSectionId: string; message: string }) => {
      this.handleStreamStart(data.chatSectionId, data.message);
    });

    // 监听流式数据事件（后备）
    this.context.eventBus.on('chat:stream:data', (data: { chatSectionId: string; chunk: any }) => {
      if (!this.streamStates.has(data.chatSectionId)) {
        this.ensureStreamState(data.chatSectionId);
      }
    });

    // 监听流式更新事件
    this.context.eventBus.on('chat:stream:update', (data: { chatSectionId: string; content: string; isComplete: boolean }) => {
      this.handleStreamUpdate(data.chatSectionId, data.content, data.isComplete);
    });

    // 监听流式结束事件
    this.context.eventBus.on('chat:stream:end', (data: { chatSectionId: string }) => {
      this.handleStreamEnd(data.chatSectionId);
    });
  }

  /**
   * 处理流式开始事件
   */
  private handleStreamStart(chatSectionId: string, userMessage: string): void {
    console.log('[ChatStreamEventHandler] chat:stream:start received:', { chatSectionId, userMessage });
    this.streamStates.set(chatSectionId, {
      userMessage,
      assistantContent: '',
    });
  }

  /**
   * 处理流式更新事件
   */
  private handleStreamUpdate(chatSectionId: string, content: string, isComplete: boolean): void {
    console.log('[ChatStreamEventHandler] chat:stream:update received:', { chatSectionId, content, isComplete });
    
    let state = this.streamStates.get(chatSectionId);
    if (!state) {
      state = this.ensureStreamState(chatSectionId);
    }

    // 更新助手内容
    state.assistantContent = content;

    // 格式化并发送历史记录
    const history = this.historyFormatter.formatStreamHistory(
      chatSectionId,
      state.userMessage,
      state.assistantContent
    );

    this.sendToWebview({
      type: 'STREAM_CHAT_HISTORY',
      chatSectionId,
      history,
      isComplete: isComplete, // 添加完成标志
    });

    // 注意：不在 handleStreamUpdate 中发送 STREAM_CHAT_HISTORY_ENDED
    // 让 handleStreamEnd 统一处理结束逻辑，避免重复发送
  }

  /**
   * 处理流式结束事件
   */
  private handleStreamEnd(chatSectionId: string): void {
    console.log('[ChatStreamEventHandler] chat:stream:end received:', { chatSectionId });
    
    // 延迟一小段时间，确保所有流式更新事件都已处理
    setTimeout(() => {
      const state = this.streamStates.get(chatSectionId);
      if (!state) {
        console.warn('[ChatStreamEventHandler] No stream state found for chatSectionId:', chatSectionId);
        this.sendToWebview({
          type: 'STREAM_CHAT_HISTORY_ENDED',
          chatSectionId,
          history: [],
        });
        return;
      }

      // 格式化并发送最终历史记录
      const history = this.historyFormatter.formatStreamHistory(
        chatSectionId,
        state.userMessage,
        state.assistantContent
      );

      this.sendToWebview({
        type: 'STREAM_CHAT_HISTORY_ENDED',
        chatSectionId,
        history,
      });

      // 清理状态
      this.streamStates.delete(chatSectionId);
    }, 100);
  }

  /**
   * 确保流式状态存在（从ChatStateService获取用户消息）
   */
  private ensureStreamState(chatSectionId: string): StreamState {
    console.warn('[ChatStreamEventHandler] No stream state found, trying to get from ChatStateService:', chatSectionId);
    
    let userMessage = '';
    if (this.chatStateService) {
      const chatState = this.chatStateService.getChatState(chatSectionId);
      userMessage = chatState?.message || '';
    }

    const state: StreamState = {
      userMessage,
      assistantContent: '',
    };
    
    this.streamStates.set(chatSectionId, state);
    return state;
  }

  /**
   * 发送消息到Webview
   */
  private sendToWebview(message: any): void {
    if (this.messageSender) {
      console.log('[ChatStreamEventHandler] Sending message to webview:', {
        type: message.type,
        chatSectionId: message.chatSectionId,
        historyLength: message.history?.length || 0,
        historyItems: message.history?.map((h: any) => ({
          id: h.id,
          entity: h.entity,
          contentLength: h.markdownText?.length || 0
        })) || []
      });
      this.messageSender.postMessage(message);
    } else {
      console.warn('[ChatStreamEventHandler] MessageSender not available, message not sent:', message);
    }
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.streamStates.clear();
    this.messageSender = null;
  }
}

