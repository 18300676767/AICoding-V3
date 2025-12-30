/**
 * Todo 列表处理器
 * 
 * 处理 Todo 列表接收和更新
 */

import { IModule, ModuleContext } from '../../../core/types';
import { TodoStateService, TodoItem } from '../services/todo-state-service';
import * as vscode from 'vscode';

/**
 * Todo 列表处理器
 */
export class TodoListHandler implements IModule {
  name = 'todo-list-handler';
  version = '1.0.0';
  dependencies = ['todo-state-service'];

  private context: ModuleContext | null = null;
  private todoStateService: TodoStateService | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 获取 Todo 状态服务
    try {
      this.todoStateService = context.injector.get<TodoStateService>(
        'todo-state-service'
      );
    } catch (error) {
      // 如果服务未注册，创建新实例
      this.todoStateService = new TodoStateService(context);
      context.injector.register('todo-state-service', this.todoStateService);
    }

    // 监听事件
    context.eventBus.on('todo:handler:list', this.handleList.bind(this));
    
    // 监听 WebSocket 消息（从通信层转发）
    context.eventBus.on('communication:websocket:message', (message) => {
      if (message.type === 'todo-list') {
        this.handleWebSocketMessage(message);
      }
    });
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理 Todo 列表
   */
  private async handleList(data: {
    sessionId: string;
    todos: TodoItem[];
  }): Promise<void> {
    if (!this.context || !this.todoStateService) {
      return;
    }

    try {
      const { sessionId, todos } = data;

      if (!sessionId) {
        console.warn('[TodoListHandler] Session ID is required');
        return;
      }

      if (!Array.isArray(todos)) {
        console.warn('[TodoListHandler] Todos must be an array');
        return;
      }

      // 设置 Todo 列表
      this.todoStateService.setTodos(sessionId, todos);

      // 发送到 UI
      this.context.eventBus.emit('ui:sidebar:message', {
        type: 'TODO_LIST_UPDATED',
        sessionId,
        todos,
      });

      console.log(`[TodoListHandler] Todo list updated for session ${sessionId}: ${todos.length} todos`);
    } catch (error: any) {
      console.error('[TodoListHandler] Failed to handle todo list:', error);
    }
  }

  /**
   * 处理 WebSocket 消息
   */
  private handleWebSocketMessage(message: any): void {
    if (!this.context || !this.todoStateService) {
      return;
    }

    try {
      const { data } = message;
      const { session_id, todos } = data || {};

      if (!session_id || !todos) {
        console.warn('[TodoListHandler] Invalid WebSocket message format');
        return;
      }

      // 转换格式并处理
      this.handleList({
        sessionId: session_id,
        todos: Array.isArray(todos) ? todos : [],
      });
    } catch (error: any) {
      console.error('[TodoListHandler] Failed to handle WebSocket message:', error);
    }
  }
}

