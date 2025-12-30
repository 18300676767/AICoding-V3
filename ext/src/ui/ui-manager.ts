/**
 * UI 管理器
 * 
 * 统一管理所有 UI 组件，包括 Sidebar 和 Panel
 */

import { IModule, ModuleContext } from '../core/types';
import { SidebarManager } from './managers/sidebar-manager';
import { PanelManager } from './managers/panel-manager';

/**
 * UI 管理器类
 */
export class UIManager implements IModule {
  name = 'ui-manager';
  version = '1.0.0';
  dependencies = ['sidebar-manager', 'panel-manager'];

  private context: ModuleContext | null = null;
  private sidebarManager: SidebarManager | null = null;
  private panelManager: PanelManager | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 获取依赖管理器
    try {
      this.sidebarManager = context.injector.get<SidebarManager>('sidebar-manager');
      this.panelManager = context.injector.get<PanelManager>('panel-manager');
    } catch (error) {
      console.error('[UIManager] Failed to get UI managers:', error);
      // 如果依赖未初始化，创建新实例
      this.sidebarManager = new SidebarManager();
      this.panelManager = new PanelManager();
      
      await this.sidebarManager.init(context);
      await this.panelManager.init(context);
      
      context.injector.register('sidebar-manager', this.sidebarManager);
      context.injector.register('panel-manager', this.panelManager);
    }

    // 监听 UI 相关事件
    context.eventBus.on('ui:show', () => this.show());
    context.eventBus.on('ui:hide', () => this.hide());
    context.eventBus.on('ui:toggle', () => this.toggle());

    console.log('[UIManager] UI manager initialized');
  }

  async destroy(): Promise<void> {
    if (this.sidebarManager) {
      await this.sidebarManager.destroy();
      this.sidebarManager = null;
    }

    if (this.panelManager) {
      await this.panelManager.destroy();
      this.panelManager = null;
    }
  }

  /**
   * 显示 UI
   */
  show(): void {
    this.sidebarManager?.show();
    this.panelManager?.createOrShow().catch(console.error);
  }

  /**
   * 隐藏 UI
   */
  hide(): void {
    this.sidebarManager?.hide();
    this.panelManager?.close();
  }

  /**
   * 切换 UI 显示状态
   */
  toggle(): void {
    // 简单实现：显示侧边栏
    this.sidebarManager?.show();
  }

  /**
   * 获取 Sidebar 管理器
   * @returns Sidebar 管理器
   */
  getSidebarManager(): SidebarManager | null {
    return this.sidebarManager;
  }

  /**
   * 获取 Panel 管理器
   * @returns Panel 管理器
   */
  getPanelManager(): PanelManager | null {
    return this.panelManager;
  }
}

