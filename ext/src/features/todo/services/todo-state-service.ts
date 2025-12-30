/**
 * Todo 状态服务
 * 
 * 管理 Todo 状态，包括任务列表、状态更新等
 */

import { ModuleContext } from '../../../core/types';

/**
 * Todo 状态枚举
 */
export enum TodoStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
}

/**
 * Todo 项
 */
export interface TodoItem {
  /** 任务 ID */
  id: string;
  
  /** 任务内容 */
  content: string;
  
  /** 任务状态 */
  status: TodoStatus;
  
  /** 依赖的任务 ID 列表 */
  depends_on: string[];
  
  /** 创建时间 */
  created_at: string;
  
  /** 完成时间（如果已完成） */
  completed_at?: string;
  
  /** 失败时间（如果已失败） */
  failed_at?: string;
  
  /** 执行结果（如果已完成） */
  result?: {
    success: boolean;
    message: string;
  };
  
  /** 错误信息（如果已失败） */
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

/**
 * Todo 状态服务类
 */
export class TodoStateService {
  private todos: Map<string, TodoItem[]> = new Map(); // session_id -> todos
  private context: ModuleContext;

  constructor(context: ModuleContext) {
    this.context = context;

    // 定期清理过期的 Todo（超过24小时）
    setInterval(() => {
      this.cleanupExpiredTodos();
    }, 60 * 60 * 1000); // 每小时清理一次
  }

  /**
   * 设置会话的 Todo 列表
   * @param sessionId 会话 ID
   * @param todos Todo 列表
   */
  setTodos(sessionId: string, todos: TodoItem[]): void {
    this.todos.set(sessionId, todos);

    // 发送 Todo 列表更新事件
    this.context.eventBus.emit('todo:state:updated', {
      sessionId,
      todos: [...todos],
    });
  }

  /**
   * 获取会话的 Todo 列表
   * @param sessionId 会话 ID
   * @returns Todo 列表
   */
  getTodos(sessionId: string): TodoItem[] {
    return this.todos.get(sessionId) || [];
  }

  /**
   * 更新 Todo 状态
   * @param sessionId 会话 ID
   * @param taskId 任务 ID
   * @param status 新状态
   * @param result 执行结果（可选）
   * @param error 错误信息（可选）
   */
  updateTodoStatus(
    sessionId: string,
    taskId: string,
    status: TodoStatus,
    result?: { success: boolean; message: string },
    error?: { code: string; message: string; details?: any }
  ): void {
    const todos = this.todos.get(sessionId);
    if (!todos) {
      console.warn(`[TodoStateService] Session ${sessionId} not found`);
      return;
    }

    const todo = todos.find(t => t.id === taskId);
    if (!todo) {
      console.warn(`[TodoStateService] Todo ${taskId} not found in session ${sessionId}`);
      return;
    }

    // 更新状态
    todo.status = status;

    // 更新时间戳
    if (status === TodoStatus.COMPLETED) {
      todo.completed_at = new Date().toISOString();
      todo.result = result;
    } else if (status === TodoStatus.FAILED) {
      todo.failed_at = new Date().toISOString();
      todo.error = error;
    }

    // 发送状态更新事件
    this.context.eventBus.emit('todo:state:updated', {
      sessionId,
      todos: [...todos],
      updatedTodo: todo,
    });
  }

  /**
   * 获取未完成的 Todo
   * @param sessionId 会话 ID
   * @returns 未完成的 Todo 列表
   */
  getPendingTodos(sessionId: string): TodoItem[] {
    const todos = this.getTodos(sessionId);
    return todos.filter(
      todo =>
        todo.status === TodoStatus.PENDING ||
        todo.status === TodoStatus.IN_PROGRESS
    );
  }

  /**
   * 检查所有 Todo 是否完成
   * @param sessionId 会话 ID
   * @returns 是否全部完成
   */
  areAllTodosCompleted(sessionId: string): boolean {
    const todos = this.getTodos(sessionId);
    if (todos.length === 0) {
      return false;
    }

    return todos.every(
      todo =>
        todo.status === TodoStatus.COMPLETED ||
        todo.status === TodoStatus.CANCELLED
    );
  }

  /**
   * 清除会话的 Todo 列表
   * @param sessionId 会话 ID
   */
  clearTodos(sessionId: string): void {
    this.todos.delete(sessionId);

    // 发送清除事件
    this.context.eventBus.emit('todo:state:cleared', {
      sessionId,
    });
  }

  /**
   * 清理过期的 Todo（超过24小时未更新）
   */
  private cleanupExpiredTodos(): void {
    const now = Date.now();
    const expireTime = 24 * 60 * 60 * 1000; // 24小时

    for (const [sessionId, todos] of this.todos.entries()) {
      // 检查是否有任何 Todo 在24小时内更新过
      const hasRecentActivity = todos.some(todo => {
        const lastUpdate = todo.completed_at || todo.failed_at || todo.created_at;
        if (!lastUpdate) {
          return false;
        }
        const lastUpdateTime = new Date(lastUpdate).getTime();
        return now - lastUpdateTime < expireTime;
      });

      // 如果没有最近的活动，清除该会话的 Todo
      if (!hasRecentActivity) {
        this.todos.delete(sessionId);
      }
    }
  }
}

