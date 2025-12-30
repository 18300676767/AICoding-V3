/**
 * 聊天流式服务
 * 
 * 处理聊天流式响应，管理流式数据累积
 */

import { ModuleContext } from '../../../core/types';
import { StreamMessage } from '../../../communication/message/types';

/**
 * 流式响应状态
 */
interface StreamState {
  chatSectionId: string;
  fullContent: string;
  isComplete: boolean;
  lastUpdateTime: number;
}

/**
 * 聊天流式服务类
 */
export class ChatStreamService {
  private streamStates: Map<string, StreamState> = new Map();
  private context: ModuleContext;

  constructor(context: ModuleContext) {
    this.context = context;
  }

  /**
   * 处理流式数据块
   * @param chatSectionId 聊天会话 ID
   * @param chunk 流式数据块
   */
  handleStreamChunk(chatSectionId: string, chunk: StreamMessage): void {
    let state = this.streamStates.get(chatSectionId);

    if (!state) {
      state = {
        chatSectionId,
        fullContent: '',
        isComplete: false,
        lastUpdateTime: Date.now(),
      };
      this.streamStates.set(chatSectionId, state);
    }

    // 累积内容
    if (chunk.content) {
      state.fullContent += chunk.content;
    }

    // 更新完成状态
    if (chunk.done || chunk.isLast) {
      state.isComplete = true;
    }

    state.lastUpdateTime = Date.now();

    // 发送更新事件
    this.context.eventBus.emit('chat:stream:update', {
      chatSectionId,
      content: state.fullContent,
      isComplete: state.isComplete,
    });
  }

  /**
   * 获取流式响应内容
   * @param chatSectionId 聊天会话 ID
   * @returns 完整内容
   */
  getStreamContent(chatSectionId: string): string {
    const state = this.streamStates.get(chatSectionId);
    return state?.fullContent || '';
  }

  /**
   * 检查流式响应是否完成
   * @param chatSectionId 聊天会话 ID
   * @returns 是否完成
   */
  isStreamComplete(chatSectionId: string): boolean {
    const state = this.streamStates.get(chatSectionId);
    return state?.isComplete || false;
  }

  /**
   * 清除流式状态
   * @param chatSectionId 聊天会话 ID
   */
  clearStream(chatSectionId: string): void {
    this.streamStates.delete(chatSectionId);
  }

  /**
   * 清除所有流式状态
   */
  clearAllStreams(): void {
    this.streamStates.clear();
  }

  /**
   * 清理过期的流式状态（超过1小时未更新）
   */
  cleanupExpiredStreams(): void {
    const now = Date.now();
    const expireTime = 60 * 60 * 1000; // 1小时

    for (const [chatSectionId, state] of this.streamStates.entries()) {
      if (now - state.lastUpdateTime > expireTime) {
        this.streamStates.delete(chatSectionId);
      }
    }
  }
}

