/**
 * Todo 管理器
 * 
 * 协调 Todo 功能的所有组件
 */

import { IModule, ModuleContext } from '../../core/types';

/**
 * Todo 管理器类
 */
export class TodoManager implements IModule {
  name = 'todo-manager';
  version = '1.0.0';

  private context: ModuleContext | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 监听 Todo 相关事件
    context.eventBus.on('todo:list', this.handleList.bind(this));
    context.eventBus.on('todo:update', this.handleUpdate.bind(this));
    context.eventBus.on('todo:execute', this.handleExecute.bind(this));
    context.eventBus.on('todo:action:list', this.handleList.bind(this));
    context.eventBus.on('todo:action:update', this.handleUpdate.bind(this));
    context.eventBus.on('todo:action:execute', this.handleExecute.bind(this));

    console.log('[TodoManager] Todo manager initialized');
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理 Todo 列表
   */
  private async handleList(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    // 转发到 Todo 列表处理器
    this.context.eventBus.emit('todo:handler:list', data);
  }

  /**
   * 处理 Todo 更新
   */
  private async handleUpdate(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    // 转发到 Todo 更新处理器
    this.context.eventBus.emit('todo:handler:update', data);
  }

  /**
   * 处理 Todo 执行
   */
  private async handleExecute(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    // 转发到 Todo 执行处理器
    this.context.eventBus.emit('todo:handler:execute', data);
  }
}

