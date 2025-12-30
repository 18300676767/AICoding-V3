/**
 * Workspace 管理器
 * 
 * 协调 Workspace 功能的所有组件
 */

import { IModule, ModuleContext } from '../../core/types';
import { FileWatcherService } from './services/file-watcher-service';

/**
 * Workspace 管理器类
 */
export class WorkspaceManager implements IModule {
  name = 'workspace-manager';
  version = '1.0.0';

  private context: ModuleContext | null = null;
  private fileWatcherService: FileWatcherService | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 初始化文件监控服务
    this.fileWatcherService = new FileWatcherService(context);
    await this.fileWatcherService.init();

    // 注册命令
    const snapshotCommand = context.vscode.commands.registerCommand(
      'aicoding.generateProjectSnapshot',
      () => {
        context.eventBus.emit('workspace:action:snapshot', {});
      }
    );

    const envCommand = context.vscode.commands.registerCommand(
      'aicoding.generateEnvSnapshot',
      () => {
        context.eventBus.emit('workspace:action:env', {});
      }
    );

    const loadHistoryCommand = context.vscode.commands.registerCommand(
      'aicoding.loadMockHistory',
      () => {
        // TODO: 实现加载示例历史
        context.vscode.window.showInformationMessage('加载示例历史功能待实现');
      }
    );

    const runBuildCommand = context.vscode.commands.registerCommand(
      'aicoding.runBuild',
      () => {
        // TODO: 实现运行构建
        context.vscode.window.showInformationMessage('运行构建功能待实现');
      }
    );

    // 注册到扩展上下文
    if (context.extensionContext) {
      context.extensionContext.subscriptions.push(
        snapshotCommand,
        envCommand,
        loadHistoryCommand,
        runBuildCommand
      );
    }

    // 监听 Workspace 相关事件
    context.eventBus.on('workspace:snapshot', this.handleSnapshot.bind(this));
    context.eventBus.on('workspace:env', this.handleEnv.bind(this));
    context.eventBus.on('workspace:action:snapshot', this.handleSnapshot.bind(this));
    context.eventBus.on('workspace:action:env', this.handleEnv.bind(this));

    console.log('[WorkspaceManager] Workspace manager initialized');
  }

  async destroy(): Promise<void> {
    // 清理资源
    if (this.fileWatcherService) {
      this.fileWatcherService.dispose();
      this.fileWatcherService = null;
    }
  }

  /**
   * 处理快照生成
   */
  private async handleSnapshot(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    // 转发到快照处理器
    this.context.eventBus.emit('workspace:handler:snapshot', data);
  }

  /**
   * 处理环境信息
   */
  private async handleEnv(data: any): Promise<void> {
    if (!this.context) {
      return;
    }

    // 转发到环境处理器
    this.context.eventBus.emit('workspace:handler:env', data);
  }
}

