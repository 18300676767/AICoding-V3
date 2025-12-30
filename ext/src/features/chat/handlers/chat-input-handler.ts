/**
 * 聊天输入处理器
 * 
 * 处理用户聊天输入，发送到 Remote Service
 */

import { IModule, ModuleContext } from '../../../core/types';
import { RemoteServiceClient } from '../../../communication/remote-service/client';
import { ChatStreamService } from '../services/chat-stream-service';
import { ChatStateService } from '../services/chat-state-service';
import * as vscode from 'vscode';

/**
 * 聊天输入数据
 */
interface ChatInputData {
  message: string;
  context?: any;
  isQuickQuestion?: boolean;
  chatSectionId?: string;
}

/**
 * 聊天输入处理器
 */
export class ChatInputHandler implements IModule {
  name = 'chat-input-handler';
  version = '1.0.0';
  dependencies = ['communication-manager', 'chat-stream-service', 'chat-state-service'];

  private context: ModuleContext | null = null;
  private remoteServiceClient: RemoteServiceClient | null = null;
  private chatStreamService: ChatStreamService | null = null;
  private chatStateService: ChatStateService | null = null;
  private currentAbortController: AbortController | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 获取依赖服务
    try {
      this.remoteServiceClient = context.injector.get<RemoteServiceClient>(
        'remote-service-client'
      );
      this.chatStreamService = context.injector.get<ChatStreamService>(
        'chat-stream-service'
      );
      this.chatStateService = context.injector.get<ChatStateService>(
        'chat-state-service'
      );
    } catch (error) {
      console.error('[ChatInputHandler] Failed to get dependencies:', error);
      return;
    }

    // 监听事件
    context.eventBus.on('chat:handler:input', this.handleInput.bind(this));
    context.eventBus.on('chat:handler:cancel', this.handleCancel.bind(this));
  }

  async destroy(): Promise<void> {
    // 取消当前请求
    if (this.currentAbortController) {
      this.currentAbortController.abort();
      this.currentAbortController = null;
    }
  }

  /**
   * 处理聊天输入
   */
  private async handleInput(data: ChatInputData): Promise<void> {
    console.log('[ChatInputHandler] Received chat:handler:input event:', data);
    console.log('[ChatInputHandler] Current abortController:', !!this.currentAbortController);
    
    if (!this.context || !this.remoteServiceClient || !this.chatStreamService || !this.chatStateService) {
      console.error('[ChatInputHandler] Missing dependencies:', {
        context: !!this.context,
        remoteServiceClient: !!this.remoteServiceClient,
        chatStreamService: !!this.chatStreamService,
        chatStateService: !!this.chatStateService,
      });
      return;
    }

    const message = (data.message || '').trim();
    if (!message) {
      console.warn('[ChatInputHandler] Empty message received');
      this.context.vscode.window.showWarningMessage('请输入有效的消息');
      return;
    }

    console.log('[ChatInputHandler] Processing chat message:', message);

    // 保存旧的 AbortController 引用，避免在 abort 时影响新请求
    const oldAbortController = this.currentAbortController;
    
    // 先创建新的 AbortController，确保新请求可以立即开始
    this.currentAbortController = new AbortController();
    const currentAbortController = this.currentAbortController;

    // 取消之前的请求（使用旧的引用）
    if (oldAbortController) {
      console.log('[ChatInputHandler] Aborting previous request');
      try {
        oldAbortController.abort();
      } catch (error) {
        console.warn('[ChatInputHandler] Error aborting previous request:', error);
      }
    }

    // 生成聊天会话 ID
    const chatSectionId = data.chatSectionId || this.generateChatSectionId();

    // 更新状态为处理中
    this.chatStateService.setChatState(chatSectionId, {
      status: 'processing',
      message: message,
    });

    // 发送开始事件
    this.context.eventBus.emit('chat:stream:start', {
      chatSectionId,
      message,
    });

    try {
      // 检查是否已被取消
      if (currentAbortController.signal.aborted) {
        console.log('[ChatInputHandler] Request was aborted before starting');
        return;
      }

      // 获取工作区根目录
      const workspaceRoot = this.context.vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      console.log('[ChatInputHandler] Calling remoteServiceClient.chatStream with:', {
        message,
        workspaceRoot,
      });

      // 发送流式聊天请求
      await this.remoteServiceClient.chatStream(
        message,
        (chunk) => {
          // 检查是否已被取消
          if (currentAbortController.signal.aborted) {
            console.log('[ChatInputHandler] Request was aborted, ignoring chunk');
            return;
          }
          console.log('[ChatInputHandler] Received stream chunk:', chunk);
          // 处理流式数据块
          this.chatStreamService?.handleStreamChunk(chatSectionId, chunk);
          
          // 发送流式数据事件
          this.context?.eventBus.emit('chat:stream:data', {
            chatSectionId,
            chunk,
          });
        },
        {
          workspaceRoot,
        }
      );
      
      console.log('[ChatInputHandler] Stream completed successfully');

      // 清理流式服务状态
      this.chatStreamService?.clearStream(chatSectionId);

      // 流式响应完成
      this.context.eventBus.emit('chat:stream:end', {
        chatSectionId,
      });

      // 更新状态为完成
      this.chatStateService.setChatState(chatSectionId, {
        status: 'completed',
      });

    } catch (error: any) {
      // 如果是 AbortError，不显示错误消息
      if (error.name === 'AbortError' || currentAbortController.signal.aborted) {
        console.log('[ChatInputHandler] Request was aborted');
        return;
      }

      console.error('[ChatInputHandler] Chat request failed:', error);

      // 清理流式服务状态
      this.chatStreamService?.clearStream(chatSectionId);

      // 发送错误事件
      this.context.eventBus.emit('chat:error', {
        chatSectionId,
        error: error.message || 'Chat request failed',
      });

      // 更新状态为错误
      this.chatStateService.setChatState(chatSectionId, {
        status: 'error',
        error: error.message,
      });

      // 显示错误消息
      if (this.context) {
        this.context.vscode.window.showErrorMessage(
          `聊天请求失败: ${error.message || 'Unknown error'}`
        );
      }
    } finally {
      // 只有在当前请求的 AbortController 才清空
      if (this.currentAbortController === currentAbortController) {
        console.log('[ChatInputHandler] Clearing currentAbortController');
        this.currentAbortController = null;
      } else {
        console.log('[ChatInputHandler] Keeping currentAbortController (new request started)');
      }
    }
  }

  /**
   * 处理聊天取消
   */
  private handleCancel(data: any): void {
    if (this.currentAbortController) {
      this.currentAbortController.abort();
      this.currentAbortController = null;
    }

    if (this.context) {
      this.context.eventBus.emit('chat:cancelled', data);
    }
  }

  /**
   * 生成聊天会话 ID
   */
  private generateChatSectionId(): string {
    return `chat-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

