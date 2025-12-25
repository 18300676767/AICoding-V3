/**
 * VS Code 插件入口
 */

import { v4 as uuidv4 } from 'uuid';
import * as vscode from 'vscode';
import { ApplyDiffRequest, ExecRequest, PreviewDiffRequest, RollbackRequest, localService } from './communication/local-service';
import { AICodingPanel } from './ui/panel';
import { AICodingSidebarViewProvider } from './ui/sidebarView';
import { TaskTreeProvider } from './ui/treeview';
import { ConfigTreeProvider } from './ui/configTreeView';
import { UserTreeProvider } from './ui/userTreeView';
import { generateEnvSnapshot, shouldRefreshSnapshot } from './utils/envSnapshot';
import { registerEnvWatcher } from './utils/envWatcher';
import * as path from 'path';

let taskProvider: TaskTreeProvider;
let configProvider: ConfigTreeProvider;
let userProvider: UserTreeProvider;
const outputChannel = vscode.window.createOutputChannel('AI Coding');
let extensionUri: vscode.Uri;
let sidebarViewProvider: AICodingSidebarViewProvider;
let envWatcher: vscode.Disposable | undefined;

function getPrimaryWorkspaceRoot(): string | undefined {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    return undefined;
  }
  return folders[0].uri.fsPath;
}

export function activate(context: vscode.ExtensionContext) {
  console.log('AI Coding 插件已激活');
  extensionUri = context.extensionUri;
  
  // 注册侧边栏视图
  sidebarViewProvider = new AICodingSidebarViewProvider(context);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      AICodingSidebarViewProvider.viewType,
      sidebarViewProvider
    )
  );

  // 启动时自动打开侧边栏视图（AI Coding 主视图）
  // 确保 WebviewView 默认可见，而不是只显示 TreeView
  setTimeout(async () => {
    try {
      // 1. 显示视图容器
      await vscode.commands.executeCommand('workbench.view.extension.aicoding');
      console.log('[Extension] 视图容器已打开');
      
      // 2. 等待视图容器显示后，确保 WebviewView 可见
      setTimeout(async () => {
        try {
          // 尝试显示并聚焦到 AI Coding WebviewView（主视图）
          // 使用 viewId.focus 命令来显示并聚焦到 WebviewView
          await vscode.commands.executeCommand(`${AICodingSidebarViewProvider.viewType}.focus`);
          console.log('[Extension] AI Coding 主视图已显示并聚焦');
        } catch (focusError) {
          console.log('[Extension] 聚焦到主视图失败，尝试显式显示:', focusError);
          // 备选方案：通过 provider 显式显示
          if (sidebarViewProvider && (sidebarViewProvider as any)._view) {
            const view = (sidebarViewProvider as any)._view as vscode.WebviewView;
            if (view && typeof view.show === 'function') {
              view.show(true);
              console.log('[Extension] 通过 show() 方法显示 WebviewView');
            }
          }
        }
      }, 800);
    } catch (error) {
      console.log('[Extension] 无法自动打开侧边栏视图:', error);
    }
  }, 1000);
  
  // 初始化 TreeView
  taskProvider = new TaskTreeProvider();
  vscode.window.createTreeView('aicodingTasks', {
    treeDataProvider: taskProvider
  });

  // 初始化配置管理 TreeView
  configProvider = new ConfigTreeProvider();
  vscode.window.createTreeView('aicodingConfig', {
    treeDataProvider: configProvider,
    showCollapseAll: true
  });
  
  // 初始化用户登录 TreeView
  userProvider = new UserTreeProvider();
  vscode.window.createTreeView('aicodingUser', {
    treeDataProvider: userProvider,
    showCollapseAll: false
  });
  
  // 注册配置编辑命令
  context.subscriptions.push(
    vscode.commands.registerCommand('aicoding.editConfig', async (key: string, currentValue: any) => {
      await handleEditConfig(key, currentValue, configProvider);
    }),
    vscode.commands.registerCommand('aicoding.refreshConfig', async () => {
      await configProvider.refresh();
    })
  );
  
  // 注册用户登录/登出命令
  context.subscriptions.push(
    vscode.commands.registerCommand('aicoding.userLogin', async () => {
      await userProvider.login();
    }),
    vscode.commands.registerCommand('aicoding.userLogout', async () => {
      await userProvider.logout();
    }),
    vscode.commands.registerCommand('aicoding.refreshUser', async () => {
      userProvider.refresh();
    })
  );
  
  // 注册命令
  const commands = [
    vscode.commands.registerCommand('aicoding.openPanel', () => {
      // 打开编辑器面板（在编辑器标签栏中）
      AICodingPanel.createOrShow(context.extensionUri);
    }),
    
    vscode.commands.registerCommand('aicoding.createResource', async () => {
      await handleCreateResource();
    }),
    
    vscode.commands.registerCommand('aicoding.previewDiff', async () => {
      await handlePreviewDiff();
    }),
    
    vscode.commands.registerCommand('aicoding.applyDiff', async () => {
      await handleApplyDiff();
    }),
    
    vscode.commands.registerCommand('aicoding.runBuild', async () => {
      await handleRunBuild();
    }),
    
    vscode.commands.registerCommand('aicoding.rollback', async () => {
      await handleRollback();
    }),

    vscode.commands.registerCommand('aicoding.generateProjectSnapshot', async () => {
      await handleGenerateProjectSnapshot();
    }),

    vscode.commands.registerCommand('aicoding.loadMockHistory', async () => {
      handleLoadMockHistory();
    }),

    vscode.commands.registerCommand('aicoding.generateEnvSnapshot', async () => {
      await handleGenerateEnvSnapshot();
    })
  ];
  
  commands.forEach(cmd => context.subscriptions.push(cmd));
  
  // 检查本地服务连接
  checkLocalService();
  
  // 默认显示侧边栏视图（独立的视图容器，与代码编辑区完全隔离）
  // 侧边栏视图在独立的视图容器中，与代码编辑区完全隔离
  // 编辑器面板（AICodingPanel）可以通过命令 'aicoding.openPanel' 手动打开
  // 但默认使用侧边栏视图，确保与代码编辑区隔离
  // 注意：WebviewView 会在用户首次点击侧边栏图标时自动显示，无需手动触发
  
  // 确保关闭任何已存在的编辑器面板，强制使用侧边栏视图
  // 这样可以避免 AI Coding 作为标签页出现在编辑器区域，与代码文件混淆
  // 侧边栏视图在独立的视图容器中，完全隔离于代码编辑区
  setTimeout(() => {
    if (AICodingPanel.currentPanel) {
      AICodingPanel.currentPanel.dispose();
      console.log('[Extension] 已关闭编辑器面板，强制使用侧边栏视图（与代码编辑区隔离）');
    }
  }, 100);
  
  // 延迟更长时间后再次尝试显示侧边栏视图（确保所有初始化完成）
  setTimeout(async () => {
    try {
      // 再次确保视图容器显示
      await vscode.commands.executeCommand('workbench.view.extension.aicoding');
      
      // 尝试通过 provider 显式显示 WebviewView
      if (sidebarViewProvider && (sidebarViewProvider as any)._view) {
        const view = (sidebarViewProvider as any)._view as vscode.WebviewView;
        if (view && typeof view.show === 'function') {
          view.show(true);
          console.log('[Extension] 通过延迟调用 show() 方法显示 WebviewView');
        }
      }
    } catch (error) {
      console.log('[Extension] 延迟显示 WebviewView 失败:', error);
    }
  }, 2000);

  // 自动刷新环境快照（所有平台，且需工作区）
  const workspaceRoot = getPrimaryWorkspaceRoot();
  if (workspaceRoot) {
    // 检查是否需要刷新快照（包括时效性检查）
    (async () => {
      const needsRefresh = await shouldRefreshSnapshot(workspaceRoot);
      
      if (needsRefresh) {
        // 异步生成/刷新快照，不阻塞激活
        generateEnvSnapshot(workspaceRoot).then(() => {
          console.log('[Extension] Environment snapshot generated/refreshed on startup');
        }).catch((err: any) => {
          console.warn('[Extension] Failed to generate/refresh initial env snapshot:', err);
        });
      } else {
        console.log('[Extension] Environment snapshot is up to date');
      }
    })();
    
    // 注册文件监听器（如果启用自动刷新）
    if (vscode.workspace.getConfiguration('aicoding').get<boolean>('envSnapshot.autoRefresh', true)) {
      envWatcher = registerEnvWatcher(workspaceRoot);
      context.subscriptions.push(envWatcher);
    }
  }
}

/**
 * 生成环境快照（env-snapshot.json）
 */
async function handleGenerateEnvSnapshot(): Promise<void> {
  const workspaceRoot = getPrimaryWorkspaceRoot();
  if (!workspaceRoot) {
    vscode.window.showErrorMessage('无法生成环境快照：未找到工作区。');
    return;
  }

  try {
    const snapshot = await generateEnvSnapshot(workspaceRoot);
    vscode.window.showInformationMessage(`环境快照已生成：${path.join(workspaceRoot, 'env-snapshot.json')}`);
    // 将部分摘要写入全局/工作区状态，便于快速注入（可选）
    await vscode.workspace.getConfiguration('aicoding').update('envSnapshot.lastGeneratedAt', snapshot.generatedAt, vscode.ConfigurationTarget.Workspace);
  } catch (error: any) {
    vscode.window.showErrorMessage(`生成环境快照失败：${error.message || error}`);
  }
}

/**
 * 预览差异
 */
async function handlePreviewDiff() {
  try {
    const request: PreviewDiffRequest = {
      changes: [
        {
          op: 'create',
          path: 'test.txt',
          content: 'Hello, AI Coding!'
        }
      ],
      traceId: uuidv4()
    };
    
    const response = await localService.previewDiff(request);
    
    vscode.window.showInformationMessage(
      `预览完成: ${response.preview.length} 个文件, ${response.conflicts.length} 个冲突`
    );
  } catch (error: any) {
    vscode.window.showErrorMessage(`预览失败: ${error.message}`);
  }
}

/**
 * 应用差异
 */
async function handleApplyDiff() {
  try {
    const request: ApplyDiffRequest = {
      changes: [
        {
          op: 'create',
          path: 'test.txt',
          content: 'Hello, AI Coding!'
        }
      ],
      atomic: true,
      createSnapshot: true,
      traceId: uuidv4()
    };
    
    const response = await localService.applyDiff(request);
    
    vscode.window.showInformationMessage(
      `应用成功: ${response.applied.length} 个文件, 快照: ${response.snapshotId}`
    );
  } catch (error: any) {
    vscode.window.showErrorMessage(`应用失败: ${error.message}`);
  }
}

/**
 * 运行构建
 */
async function handleRunBuild() {
  try {
    const request: ExecRequest = {
      cmd: 'npm',
      args: ['run', 'build'],
      timeoutMs: 300000,
      traceId: uuidv4()
    };
    
    const response = await localService.executeCommand(request);
    
    if (response.exitCode === 0) {
      vscode.window.showInformationMessage(
        `构建成功 (${response.durationMs}ms)`
      );
    } else {
      vscode.window.showErrorMessage(
        `构建失败 (退出码: ${response.exitCode})`
      );
    }
  } catch (error: any) {
    vscode.window.showErrorMessage(`执行失败: ${error.message}`);
  }
}

/**
 * 回滚
 */
async function handleRollback() {
  const snapshotId = await vscode.window.showInputBox({
    prompt: '请输入快照ID',
    placeHolder: 'snap-xxx'
  });
  
  if (!snapshotId) {
    return;
  }
  
  try {
    const request: RollbackRequest = {
      snapshotId,
      traceId: uuidv4()
    };
    
    const response = await localService.rollback(request);
    
    if (response.restored) {
      vscode.window.showInformationMessage('回滚成功');
    }
  } catch (error: any) {
    vscode.window.showErrorMessage(`回滚失败: ${error.message}`);
  }
}

/**
 * 生成项目快照
 */
async function handleGenerateProjectSnapshot() {
  // 不再强制打开面板，侧边栏视图会自动显示

  try {
    const workspaceRoot = getPrimaryWorkspaceRoot();
    if (!workspaceRoot) {
      vscode.window.showWarningMessage('当前没有打开的工作区，无法生成项目快照。');
      return;
    }

    const response = await localService.generateProjectSnapshot({ save: true, workspaceRoot });
    const snapshot = response.snapshot;
    const relativeSavedPath =
      response.savedTo && vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0
        ? vscode.workspace.asRelativePath(response.savedTo, false)
        : response.savedTo;

    outputChannel.appendLine(`[项目快照] 生成时间: ${snapshot.generatedAt}`);
    outputChannel.appendLine(snapshot.summaryText);
    if (relativeSavedPath) {
      outputChannel.appendLine(`快照文件: ${relativeSavedPath}`);
    }
    outputChannel.appendLine('---');
    outputChannel.show(true);

    vscode.window.showInformationMessage(
      relativeSavedPath ? `项目快照已生成并保存到 ${relativeSavedPath}` : '项目快照已生成'
    );

    // 发送到侧边栏视图
    if (sidebarViewProvider) {
      sidebarViewProvider.sendProjectSnapshot(snapshot);
    }
    // 保留对 AICodingPanel 的支持（如果用户仍在使用编辑器面板）
    AICodingPanel.postProjectSnapshot(snapshot);
  } catch (error: any) {
    vscode.window.showErrorMessage(`生成项目快照失败: ${error.message}`);
    if (error.message) {
      if (sidebarViewProvider) {
        sidebarViewProvider.sendProjectSnapshotError(error.message);
      }
      // 保留对 AICodingPanel 的支持（如果用户仍在使用编辑器面板）
      AICodingPanel.postProjectSnapshotError(error.message);
    }
  }
}

/**
 * 检查本地服务连接
 */
async function checkLocalService() {
  try {
    const health = await localService.healthCheck();
    vscode.window.setStatusBarMessage(
      `AI Coding: 已连接`,
      3000
    );
  } catch (error) {
    vscode.window.setStatusBarMessage(
      'AI Coding: 本地服务未连接',
      5000
    );
  }
}

/**
 * 创建文件或目录
 */
async function handleCreateResource() {
  const typePick = await vscode.window.showQuickPick([
    { label: '文件', description: '创建新文件', value: 'file' as const },
    { label: '目录', description: '创建新目录（可递归）', value: 'directory' as const }
  ], {
    placeHolder: '选择要创建的资源类型',
    ignoreFocusOut: true
  });

  if (!typePick) {
    return;
  }

  // 如果是文件，先获取文件名，然后提供路径建议
  let normalizedPath: string;
  
  if (typePick.value === 'file') {
    // 先获取文件名
    const fileName = await vscode.window.showInputBox({
      prompt: '请输入文件名（例如 Button.tsx、utils.ts）',
      ignoreFocusOut: true
    });

    if (!fileName || !fileName.trim()) {
      return;
    }

    const trimmedFileName = fileName.trim();

    // 获取路径建议
    try {
      const suggestions = await localService.suggestPath({ fileName: trimmedFileName });
      
      if (suggestions.suggestions && suggestions.suggestions.length > 0) {
        // 让用户选择建议的路径或输入自定义路径
        const suggestionItems = suggestions.suggestions.map(s => ({
          label: s.path,
          description: s.reason,
          detail: `置信度: ${s.confidence === 'high' ? '高' : s.confidence === 'medium' ? '中' : '低'}`,
          value: s.path
        }));

        suggestionItems.push({
          label: '$(edit) 自定义路径...',
          description: '输入自定义路径',
          detail: '',
          value: '__custom__'
        });

        const pathPick = await vscode.window.showQuickPick(suggestionItems, {
          placeHolder: '选择建议的路径或输入自定义路径',
          ignoreFocusOut: true
        });

        if (!pathPick) {
          return;
        }

        if (pathPick.value === '__custom__') {
          // 用户选择自定义路径
          const customPath = await vscode.window.showInputBox({
            prompt: `请输入${typePick.label}相对路径（例如 src/example/${trimmedFileName}）`,
            ignoreFocusOut: true,
            value: trimmedFileName // 默认值
          });

          if (!customPath || !customPath.trim()) {
            return;
          }
          normalizedPath = customPath.trim();
        } else {
          normalizedPath = pathPick.value;
        }
      } else {
        // 没有建议，直接输入路径
        const targetPath = await vscode.window.showInputBox({
          prompt: `请输入${typePick.label}相对路径（例如 src/example/${trimmedFileName}）`,
          ignoreFocusOut: true,
          value: trimmedFileName
        });

        if (!targetPath || !targetPath.trim()) {
          return;
        }
        normalizedPath = targetPath.trim();
      }

      // 验证路径约定
      try {
        const validation = await localService.validatePath({ path: normalizedPath });
        if (validation.warnings && validation.warnings.length > 0) {
          const showWarning = await vscode.window.showWarningMessage(
            `路径警告：${validation.warnings.join('; ')}\n是否继续？`,
            { modal: true },
            '继续',
            '取消'
          );
          if (showWarning !== '继续') {
            return;
          }
        }
      } catch (validationError) {
        // 验证失败不影响创建，只记录日志
        outputChannel.appendLine(`[路径验证] ${validationError}`);
      }
    } catch (suggestionError) {
      // 获取建议失败，回退到直接输入
      outputChannel.appendLine(`[路径建议] 获取建议失败，使用直接输入: ${suggestionError}`);
      const targetPath = await vscode.window.showInputBox({
        prompt: `请输入${typePick.label}相对路径（例如 src/example/${trimmedFileName}）`,
        ignoreFocusOut: true,
        value: trimmedFileName
      });

      if (!targetPath || !targetPath.trim()) {
        return;
      }
      normalizedPath = targetPath.trim();
    }
  } else {
    // 目录创建，直接输入路径
    const targetPath = await vscode.window.showInputBox({
      prompt: `请输入${typePick.label}相对路径（例如 src/components）`,
      ignoreFocusOut: true
    });

    if (!targetPath) {
      return;
    }

    normalizedPath = targetPath.trim();
    if (!normalizedPath) {
      vscode.window.showErrorMessage('路径不能为空');
      return;
    }
  }

  const traceId = uuidv4();
  outputChannel.appendLine(`[${traceId}] 创建${typePick.label}: ${normalizedPath}`);

  try {
    if (typePick.value === 'directory') {
      const confirm = await vscode.window.showInformationMessage(`将创建目录 ${normalizedPath}`, { modal: true }, '执行');
      if (confirm !== '执行') {
        outputChannel.appendLine(`[${traceId}] 用户取消目录创建`);
        return;
      }

      const workspaceRoot = getPrimaryWorkspaceRoot();
      await localService.applyDiff({
        changes: [
          {
            op: 'mkdirs',
            path: normalizedPath
          }
        ],
        atomic: true,
        createSnapshot: true,
        traceId,
        workspaceRoot: workspaceRoot
      });

      vscode.window.showInformationMessage(`目录 ${normalizedPath} 创建成功`);
      taskProvider.addTask(`创建目录: ${normalizedPath}`, traceId);
      outputChannel.appendLine(`[${traceId}] 目录创建成功`);
      outputChannel.show(true);
      return;
    }

    const content = await vscode.window.showInputBox({
      prompt: '输入文件初始内容（可留空，可粘贴多行文本）',
      ignoreFocusOut: true,
      value: ''
    });

    const change = {
      op: 'create' as const,
      path: normalizedPath,
      content: content ?? ''
    };

    outputChannel.appendLine(`[${traceId}] 预览文件创建 diff`);
    const previewRequest: PreviewDiffRequest = {
      changes: [change],
      traceId
    };

    const previewResponse = await localService.previewDiff(previewRequest);

    if (previewResponse.conflicts.length > 0) {
      previewResponse.conflicts.forEach(conflict => outputChannel.appendLine(`[${traceId}] 冲突: ${conflict}`));
      outputChannel.show(true);
      vscode.window.showErrorMessage(`创建失败，存在冲突: ${previewResponse.conflicts.join('; ')}`);
      return;
    }

    if (previewResponse.preview.length > 0) {
      previewResponse.preview.forEach(item => {
        outputChannel.appendLine(`--- 预览 ${item.path} ---`);
        outputChannel.appendLine(item.diff);
      });
      outputChannel.show(true);
    }

    const confirm = await vscode.window.showInformationMessage(`预览完成，是否创建文件 ${normalizedPath}?`, { modal: true }, '执行');
    if (confirm !== '执行') {
      outputChannel.appendLine(`[${traceId}] 用户取消文件创建`);
      return;
    }

    const workspaceRoot = getPrimaryWorkspaceRoot();
    const applyRequest: ApplyDiffRequest = {
      changes: [change],
      atomic: true,
      createSnapshot: true,
      traceId,
      workspaceRoot: workspaceRoot
    };

    const applyResponse = await localService.applyDiff(applyRequest);

    if (applyResponse.conflicts.length > 0) {
      applyResponse.conflicts.forEach(conflict => outputChannel.appendLine(`[${traceId}] 冲突: ${conflict}`));
      outputChannel.show(true);
      vscode.window.showErrorMessage(`创建失败，存在冲突: ${applyResponse.conflicts.join('; ')}`);
      return;
    }

    vscode.window.showInformationMessage(`文件 ${normalizedPath} 创建成功`);
    taskProvider.addTask(`创建文件: ${normalizedPath}`, traceId);
    outputChannel.appendLine(`[${traceId}] 文件创建成功`);
    outputChannel.show(true);
  } catch (error: any) {
    const message = error?.message || String(error);
    outputChannel.appendLine(`[${traceId}] 创建失败: ${message}`);
    outputChannel.show(true);
    vscode.window.showErrorMessage(`创建失败: ${message}`);
  }
}

function handleLoadMockHistory() {
  // 优先使用侧边栏视图
  if (sidebarViewProvider) {
    AICodingSidebarViewProvider.postMockHistorySample();
    vscode.window.showInformationMessage('Mock 历史记录已推送到侧边栏。');
  } else if (AICodingPanel.currentPanel) {
    AICodingPanel.postMockHistorySample();
    vscode.window.showInformationMessage('Mock 历史记录已推送到面板。');
  } else {
    vscode.window.showWarningMessage('请先打开 AI Coding 侧边栏或面板。');
  }
}

/**
 * 编辑配置
 */
async function handleEditConfig(
  key: string,
  currentValue: any,
  configProvider: ConfigTreeProvider
): Promise<void> {
  const keyParts = key.split('.');
  const fieldName = keyParts[keyParts.length - 1];
  
  let newValue: any;
  
  if (typeof currentValue === 'boolean') {
    // 布尔值：切换
    newValue = !currentValue;
  } else if (typeof currentValue === 'number') {
    // 数字：输入框
    const input = await vscode.window.showInputBox({
      prompt: `输入 ${fieldName} 的新值`,
      value: String(currentValue),
      validateInput: (value) => {
        const num = Number(value);
        if (isNaN(num)) {
          return '请输入有效的数字';
        }
        return null;
      }
    });
    if (input === undefined) return;
    newValue = Number(input);
  } else {
    // 字符串：输入框
    const input = await vscode.window.showInputBox({
      prompt: `输入 ${fieldName} 的新值`,
      value: String(currentValue)
    });
    if (input === undefined) return;
    newValue = input;
  }
  
  await configProvider.updateConfig(key, newValue);
}

export function deactivate() {
  console.log('AI Coding 插件已停用');
}

