/**
 * Workspace 环境服务
 * 
 * 收集和管理工作区环境信息
 */

import { ModuleContext } from '../../../core/types';
import * as vscode from 'vscode';
import * as os from 'os';
import * as path from 'path';

/**
 * 环境信息
 */
export interface EnvInfo {
  /** 操作系统 */
  os: string;
  
  /** 工作区根目录 */
  workspaceRoot: string;
  
  /** 打开的文件 */
  openFiles: Array<{
    path: string;
    language: string;
  }>;
  
  /** 环境变量（部分） */
  envVars: Record<string, string>;
  
  /** Node.js 版本（如果可用） */
  nodeVersion?: string;
  
  /** Python 版本（如果可用） */
  pythonVersion?: string;
  
  /** Git 信息（如果可用） */
  git?: {
    branch?: string;
    remote?: string;
  };
}

/**
 * Workspace 环境服务类
 */
export class WorkspaceEnvService {
  private context: ModuleContext;
  private vscode: typeof vscode;
  private cachedEnvInfo: EnvInfo | null = null;
  private cacheExpiry: number = 0;
  private cacheTTL: number = 5 * 60 * 1000; // 5分钟

  constructor(context: ModuleContext) {
    this.context = context;
    this.vscode = context.vscode;
  }

  /**
   * 获取环境信息
   * @param forceRefresh 是否强制刷新
   * @returns 环境信息
   */
  async getEnvInfo(forceRefresh: boolean = false): Promise<EnvInfo> {
    const now = Date.now();

    // 使用缓存（如果未过期且不强制刷新）
    if (!forceRefresh && this.cachedEnvInfo && now < this.cacheExpiry) {
      return this.cachedEnvInfo;
    }

    // 收集环境信息
    const envInfo: EnvInfo = {
      os: `${os.type()} ${os.release()}`,
      workspaceRoot: this.getWorkspaceRoot() || '',
      openFiles: this.getOpenFiles(),
      envVars: this.getEnvVars(),
    };

    // 收集额外信息（异步，不阻塞）
    this.collectAdditionalInfo(envInfo).catch(error => {
      console.warn('[WorkspaceEnvService] Failed to collect additional info:', error);
    });

    // 更新缓存
    this.cachedEnvInfo = envInfo;
    this.cacheExpiry = now + this.cacheTTL;

    return envInfo;
  }

  /**
   * 获取工作区根目录
   */
  private getWorkspaceRoot(): string | undefined {
    const folders = this.vscode.workspace.workspaceFolders;
    return folders?.[0]?.uri.fsPath;
  }

  /**
   * 获取打开的文件
   */
  private getOpenFiles(): Array<{ path: string; language: string }> {
    const editors = this.vscode.window.visibleTextEditors;
    return editors.map(editor => ({
      path: editor.document.uri.fsPath,
      language: editor.document.languageId,
    }));
  }

  /**
   * 获取环境变量（部分）
   */
  private getEnvVars(): Record<string, string> {
    const env: Record<string, string> = {};
    const importantVars = [
      'PATH',
      'HOME',
      'USER',
      'SHELL',
      'LANG',
      'NODE_ENV',
      'PYTHONPATH',
    ];

    for (const key of importantVars) {
      const value = process.env[key];
      if (value) {
        env[key] = value;
      }
    }

    return env;
  }

  /**
   * 收集额外信息
   */
  private async collectAdditionalInfo(envInfo: EnvInfo): Promise<void> {
    // 收集 Node.js 版本
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const { stdout } = await execAsync('node --version');
      envInfo.nodeVersion = stdout.trim();
    } catch (error) {
      // Node.js 不可用
    }

    // 收集 Python 版本
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const { stdout } = await execAsync('python --version');
      envInfo.pythonVersion = stdout.trim();
    } catch (error) {
      // Python 不可用
    }

    // 收集 Git 信息
    const workspaceRoot = this.getWorkspaceRoot();
    if (workspaceRoot) {
      try {
        const { exec } = await import('child_process');
        const { promisify } = await import('util');
        const execAsync = promisify(exec);

        const gitDir = path.join(workspaceRoot, '.git');
        // 检查是否是 Git 仓库
        // 这里简化处理，实际应该使用 git 命令
        envInfo.git = {};
      } catch (error) {
        // Git 不可用或不是 Git 仓库
      }
    }
  }

  /**
   * 清除缓存
   */
  clearCache(): void {
    this.cachedEnvInfo = null;
    this.cacheExpiry = 0;
  }
}

