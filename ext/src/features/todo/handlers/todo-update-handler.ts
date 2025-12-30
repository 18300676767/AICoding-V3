/**
 * Todo 更新处理器
 * 
 * 处理 Todo 状态更新
 */

import { IModule, ModuleContext } from '../../../core/types';
import { TodoStateService, TodoStatus } from '../services/todo-state-service';
import * as vscode from 'vscode';

/**
 * Todo 更新处理器
 */
export class TodoUpdateHandler implements IModule {
  name = 'todo-update-handler';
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
      console.error('[TodoUpdateHandler] Failed to get todo state service:', error);
      return;
    }

    // 监听事件
    context.eventBus.on('todo:handler:update', this.handleUpdate.bind(this));
    
    // 监听 WebSocket 消息（从通信层转发）
    context.eventBus.on('communication:websocket:message', (message) => {
      if (message.type === 'todo-task-完成' || message.type === 'todo-task-失败') {
        this.handleWebSocketMessage(message);
      }
    });
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理 Todo 更新
   */
  private async handleUpdate(data: {
    sessionId: string;
    taskId: string;
    status: TodoStatus;
    result?: { success: boolean; message: string };
    error?: { code: string; message: string; details?: any };
  }): Promise<void> {
    if (!this.context || !this.todoStateService) {
      return;
    }

    try {
      const { sessionId, taskId, status, result, error } = data;

      if (!sessionId || !taskId) {
        console.warn('[TodoUpdateHandler] Session ID and Task ID are required');
        return;
      }

      // 更新 Todo 状态
      this.todoStateService.updateTodoStatus(sessionId, taskId, status, result, error);

      // 发送到 UI
      this.context.eventBus.emit('ui:sidebar:message', {
        type: 'TODO_UPDATED',
        sessionId,
        taskId,
        status,
      });

      // 检查是否所有 Todo 都已完成
      if (this.todoStateService.areAllTodosCompleted(sessionId)) {
        this.context.eventBus.emit('todo:all:completed', {
          sessionId,
        });

        // 发送到 UI
        this.context.eventBus.emit('ui:sidebar:message', {
          type: 'ALL_TODOS_COMPLETED',
          sessionId,
        });
      }

      console.log(`[TodoUpdateHandler] Todo ${taskId} updated to ${status} in session ${sessionId}`);
    } catch (error: any) {
      console.error('[TodoUpdateHandler] Failed to handle todo update:', error);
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
      const { type, data } = message;
      const { session_id, task_id, status, result, error } = data || {};

      if (!session_id || !task_id) {
        console.warn('[TodoUpdateHandler] Invalid WebSocket message format');
        return;
      }

      // 转换状态
      let todoStatus: TodoStatus;
      if (type === 'todo-task-完成') {
        todoStatus = TodoStatus.COMPLETED;
      } else if (type === 'todo-task-失败') {
        todoStatus = TodoStatus.FAILED;
      } else {
        todoStatus = status as TodoStatus || TodoStatus.PENDING;
      }

      // 处理更新
      this.handleUpdate({
        sessionId: session_id,
        taskId: task_id,
        status: todoStatus,
        result: result,
        error: error,
      });
    } catch (error: any) {
      console.error('[TodoUpdateHandler] Failed to handle WebSocket message:', error);
    }
  }
}

