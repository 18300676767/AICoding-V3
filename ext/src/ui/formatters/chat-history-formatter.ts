/**
 * 聊天历史记录格式化器
 * 
 * 负责将聊天数据格式化为前端期望的历史记录格式
 * 职责单一：数据格式转换
 */

/**
 * 聊天历史记录项
 */
export interface ChatHistoryItem {
  id: string;
  chatSectionId: string;
  entity: 'USER' | 'ASSISTANT';
  markdownText: string;
  timestamp: number;
  workspaceChange?: any;
}

/**
 * 聊天历史记录格式化器
 */
export class ChatHistoryFormatter {
  /**
   * 格式化流式历史记录
   * 
   * @param chatSectionId 聊天会话ID
   * @param userMessage 用户消息
   * @param assistantContent 助手内容
   * @returns 格式化后的历史记录数组
   */
  formatStreamHistory(
    chatSectionId: string,
    userMessage: string,
    assistantContent: string
  ): ChatHistoryItem[] {
    const history: ChatHistoryItem[] = [];
    const timestamp = Date.now();

    // 只有当用户消息存在时才添加用户消息
    if (userMessage) {
      history.push({
        id: `${chatSectionId}-user`,
        chatSectionId,
        entity: 'USER',
        markdownText: userMessage,
        timestamp,
      });
    }

    // 添加助手消息（即使内容为空也要添加，以便前端显示流式效果）
    history.push({
      id: `${chatSectionId}-assistant`,
      chatSectionId,
      entity: 'ASSISTANT',
      markdownText: assistantContent,
      timestamp,
    });

    return history;
  }

  /**
   * 格式化完整历史记录
   * 
   * @param chatSectionId 聊天会话ID
   * @param messages 消息列表
   * @returns 格式化后的历史记录数组
   */
  formatFullHistory(
    chatSectionId: string,
    messages: Array<{ role: string; content: string; timestamp?: number }>
  ): ChatHistoryItem[] {
    return messages.map((msg, index) => ({
      id: `${chatSectionId}-${index}`,
      chatSectionId,
      entity: msg.role === 'user' ? 'USER' : 'ASSISTANT',
      markdownText: msg.content,
      timestamp: msg.timestamp || Date.now(),
    }));
  }
}

