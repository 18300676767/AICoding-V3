/**
 * 文件变化监控服务
 * 监控工作区文件变化，通知 local-service
 */

import { ModuleContext } from '../../../core/types';
import { LocalServiceClient } from '../../../communication/local-service/client';
import * as vscode from 'vscode';
import * as path from 'path';

/**
 * 文件变化类型
 */
export type FileChangeType = 'created' | 'modified' | 'deleted';

/**
 * 文件变化事件
 */
export interface FileChangeEvent {
  filePath: string;
  changeType: FileChangeType;
  timestamp: number;
}

/**
 * 文件变化监控服务类
 */
export class FileWatcherService {
  private context: ModuleContext;
  private localServiceClient: LocalServiceClient | null = null;
  private fileWatchers: vscode.FileSystemWatcher[] = [];
  private isInitialized = false;

  constructor(context: ModuleContext) {
    this.context = context;

    // 获取 Local Service 客户端
    try {
      this.localServiceClient = context.injector.get<LocalServiceClient>(
        'local-service-client'
      );
    } catch (error) {
      console.warn('[FileWatcherService] Local Service client not available');
    }
  }

  /**
   * 初始化文件监控
   */
  async init(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    const workspaceFolders = this.context.vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
      console.log('[FileWatcherService] No workspace folders, skipping file watcher initialization');
      return;
    }

    // 为每个工作区创建文件监控器
    for (const folder of workspaceFolders) {
      const watcher = this.context.vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(folder, '**/*')
      );

      // 监听文件创建
      watcher.onDidCreate(async (uri) => {
        await this.handleFileChange(uri, 'created');
      });

      // 监听文件修改
      watcher.onDidChange(async (uri) => {
        await this.handleFileChange(uri, 'modified');
      });

      // 监听文件删除
      watcher.onDidDelete(async (uri) => {
        await this.handleFileChange(uri, 'deleted');
      });

      this.fileWatchers.push(watcher);

      // 注册到扩展上下文
      if (this.context.extensionContext) {
        this.context.extensionContext.subscriptions.push(watcher);
      }
    }

    this.isInitialized = true;
    console.log('[FileWatcherService] File watcher initialized');

    // 工作区打开时触发项目扫描
    await this.triggerProjectScan();
  }

  /**
   * 处理文件变化
   */
  private async handleFileChange(uri: vscode.Uri, changeType: FileChangeType): Promise<void> {
    try {
      const filePath = uri.fsPath;
      
      // 过滤不需要监控的文件
      if (this.shouldIgnore(filePath)) {
        return;
      }

      console.log('[FileWatcherService] File change detected:', { 
        filePath, 
        changeType,
        timestamp: new Date().toISOString(),
      });

      // 通知 local-service（触发增量 AST 解析）
      if (this.localServiceClient) {
        try {
          console.log('[FileWatcherService] Notifying local-service about file change:', { filePath, changeType });
          const startTime = Date.now();
          
          const result = await this.localServiceClient.notifyFileChange(filePath, changeType, true, true);
          
          const duration = Date.now() - startTime;
          
          if (result?.ast_parsed) {
            console.log('[FileWatcherService] File change processed and AST parsed:', { 
              filePath, 
              changeType,
              duration: `${duration}ms`,
              status: result.status,
              message: result.message,
            });
          } else {
            console.log('[FileWatcherService] File change notified (AST not parsed):', { 
              filePath, 
              changeType,
              duration: `${duration}ms`,
              status: result?.status,
              reason: result?.message || 'File type not supported or parse failed',
            });
          }
        } catch (error: any) {
          console.error('[FileWatcherService] Failed to notify file change:', {
            filePath,
            changeType,
            error: error?.message || String(error),
            stack: error?.stack,
          });
        }
      } else {
        console.warn('[FileWatcherService] Local Service client not available, skipping file change notification');
      }

      // 发送事件
      this.context.eventBus.emit('workspace:file:change', {
        filePath,
        changeType,
        timestamp: Date.now(),
      });
    } catch (error) {
      console.error('[FileWatcherService] Error handling file change:', error);
    }
  }

  /**
   * 检查文件是否应该被忽略
   */
  private shouldIgnore(filePath: string): boolean {
    const ignorePatterns = [
      /node_modules/,
      /\.git/,
      /__pycache__/,
      /\.pytest_cache/,
      /\.venv/,
      /venv/,
      /\.vscode/,
      /\.idea/,
      /\.vs/,
      /dist/,
      /build/,
      /\.next/,
      /\.nuxt/,
      /target/,
      /bin/,
      /obj/,
      /\.log$/,
      /\.tmp$/,
      /\.cache$/,
    ];

    return ignorePatterns.some(pattern => pattern.test(filePath));
  }

  /**
   * 触发项目扫描
   */
  private async triggerProjectScan(): Promise<void> {
    const workspaceFolders = this.context.vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
      return;
    }

    // 延迟触发，避免启动时立即扫描
    setTimeout(async () => {
      try {
        if (this.localServiceClient) {
          const workspaceRoot = workspaceFolders[0].uri.fsPath;
          const startTime = Date.now();
          
          console.log('[FileWatcherService] ====== Project Initialization Started ======');
          console.log('[FileWatcherService] Workspace root:', workspaceRoot);
          console.log('[FileWatcherService] Triggering project scan...');
          
          // 1. 调用 local-service 的项目信息获取 API（会自动上传到 remote-service）
          if (!this.localServiceClient) {
            console.warn('[FileWatcherService] Local Service client not available, skipping project initialization');
            return;
          }
          
          try {
            const projectInfoStart = Date.now();
            const projectInfo = await this.localServiceClient.getProjectInfo(workspaceRoot);
            const projectInfoDuration = Date.now() - projectInfoStart;
            
            console.log('[FileWatcherService] Project info scan completed:', {
              duration: `${projectInfoDuration}ms`,
              projectId: projectInfo?.project_id,
              projectType: projectInfo?.project_type,
              techStack: projectInfo?.tech_stack,
              fileCount: projectInfo?.statistics?.file_count,
            });
          } catch (error: any) {
            console.error('[FileWatcherService] Project info scan failed:', {
              error: error?.message || String(error),
              stack: error?.stack,
            });
          }
          
          // 2. 触发 AST 解析和上报（后台异步执行，不阻塞）
          setTimeout(async () => {
            if (!this.localServiceClient) {
              console.warn('[FileWatcherService] Local Service client not available, skipping AST parsing');
              return;
            }
            
            try {
              console.log('[FileWatcherService] Triggering AST parsing...');
              const astStart = Date.now();
              
              // 解析所有文件（不限制数量）
              // 注意：这可能会在大型项目中导致启动时间较长
              const astResult = await this.localServiceClient.parseProjectAST(workspaceRoot, undefined);
              const astDuration = Date.now() - astStart;
              
              console.log('[FileWatcherService] AST parsing completed:', {
                duration: `${astDuration}ms`,
                totalFiles: astResult?.total_files,
                parsedFiles: astResult?.parsed_files,
                successRate: astResult?.parsed_files && astResult?.total_files 
                  ? `${(astResult.parsed_files / astResult.total_files * 100).toFixed(1)}%`
                  : 'N/A',
              });
              
              const totalDuration = Date.now() - startTime;
              console.log('[FileWatcherService] ====== Project Initialization Completed ======');
              console.log('[FileWatcherService] Total initialization time:', `${totalDuration}ms`);
            } catch (error: any) {
              console.error('[FileWatcherService] AST parsing failed:', {
                error: error?.message || String(error),
                stack: error?.stack,
              });
            }
          }, 1000); // 延迟 1 秒后触发 AST 解析
        } else {
          console.warn('[FileWatcherService] Local Service client not available, skipping project initialization');
        }
      } catch (error: any) {
        console.error('[FileWatcherService] Project initialization failed:', {
          error: error?.message || String(error),
          stack: error?.stack,
        });
      }
    }, 2000); // 延迟 2 秒
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.fileWatchers.forEach(watcher => watcher.dispose());
    this.fileWatchers = [];
    this.isInitialized = false;
  }
}

