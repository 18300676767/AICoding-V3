import * as vscode from 'vscode';
import { generateEnvSnapshot } from './envSnapshot';

const DEBOUNCE_MS = 3000; // 增加防抖时间，避免频繁刷新

export function registerEnvWatcher(workspaceRoot: string) {
  // 创建多个监听器，确保捕获所有文件变化
  // 监听所有文件（包括隐藏文件）
  const fileWatcher = vscode.workspace.createFileSystemWatcher('**/*', false, false, false);
  // 监听目录变化
  const dirWatcher = vscode.workspace.createFileSystemWatcher('**/', false, false, false);
  
  let timer: NodeJS.Timeout | undefined;
  let isRefreshing = false;

  const trigger = () => {
    if (isRefreshing) {
      // 如果正在刷新，忽略新的触发
      return;
    }

    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      if (isRefreshing) return;
      
      isRefreshing = true;
      try {
        await generateEnvSnapshot(workspaceRoot);
        vscode.window.setStatusBarMessage('$(check) 环境快照已自动刷新', 2000);
      } catch (err) {
        console.warn('[EnvWatcher] auto refresh failed', err);
        vscode.window.setStatusBarMessage('$(warning) 环境快照刷新失败', 2000);
      } finally {
        isRefreshing = false;
      }
    }, DEBOUNCE_MS);
  };

  // 监听文件变化
  fileWatcher.onDidChange(trigger);
  fileWatcher.onDidCreate(trigger);
  fileWatcher.onDidDelete(trigger);

  // 监听目录变化
  dirWatcher.onDidChange(trigger);
  dirWatcher.onDidCreate(trigger);
  dirWatcher.onDidDelete(trigger);

  // 返回一个组合的 Disposable
  const disposable: vscode.Disposable = {
    dispose: () => {
      fileWatcher.dispose();
      dirWatcher.dispose();
      if (timer) clearTimeout(timer);
    }
  };

  return disposable;
}

