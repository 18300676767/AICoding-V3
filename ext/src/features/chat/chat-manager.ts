/**
 * Chat 管理器
 * 
 * 协调聊天功能的所有组件
 */

import { IModule, ModuleContext } from '../../core/types';

/**
 * Chat 管理器类
 */
export class ChatManager implements IModule {
  name = 'chat-manager';
  version = '1.0.0';

  private context: ModuleContext | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 监听聊天相关事件
    context.eventBus.on('chat:input', this.handleChatInput.bind(this));
    context.eventBus.on('chat:action:quick-question', this.handleQuickQuestion.bind(this));
    context.eventBus.on('chat:cancel', this.handleChatCancel.bind(this));

    console.log('[ChatManager] Chat manager initialized');
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理聊天输入
   */
  private async handleChatInput(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    console.log('[ChatManager] Received chat:input event:', data);
    // 转发到聊天输入处理器
    console.log('[ChatManager] Emitting chat:handler:input event');
    this.context.eventBus.emit('chat:handler:input', data);
  }

  /**
   * 处理快速问答
   */
  private async handleQuickQuestion(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    // 转发到聊天输入处理器，并标记为快速问答
    this.context.eventBus.emit('chat:handler:input', {
      ...data,
      isQuickQuestion: true,
    });
  }

  /**
   * 处理聊天取消
   */
  private async handleChatCancel(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    // 转发到聊天取消处理器
    this.context.eventBus.emit('chat:handler:cancel', data);
  }
}

