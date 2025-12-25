/**
 * AI Coding 面板（Webview）
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { localService, ProjectSnapshot } from '../communication/local-service';
import { WebviewBase } from './webviewBase';
import { extractWorkspaceChange, WorkspaceChangeFile } from './diffMetadataExtractor';

export class AICodingPanel extends WebviewBase {
  public static currentPanel: AICodingPanel | undefined;
  public static readonly viewType = 'aicodingPanel';
  
  private readonly _panel: vscode.WebviewPanel;
  private _disposables: vscode.Disposable[] = [];
  private geminiHistory: GeminiHistoryItem[] = [];
  private nextChatSectionCounter = 1;
  private currentChatAbortController: AbortController | null = null;
  private currentChatSectionId: string | null = null;
  
  public static postProjectSnapshot(snapshot: ProjectSnapshot) {
    if (AICodingPanel.currentPanel) {
      AICodingPanel.currentPanel.sendProjectSnapshot(snapshot);
    }
  }
  
  public static postProjectSnapshotError(error: string) {
    if (AICodingPanel.currentPanel) {
      AICodingPanel.currentPanel.sendProjectSnapshotError(error);
    }
  }

  public static postMockHistorySample() {
    AICodingPanel.currentPanel?.sendMockHistorySample();
  }
  
  public static createOrShow(extensionUri: vscode.Uri) {
    // 如果已经有面板，显示它（固定在右侧）
    if (AICodingPanel.currentPanel) {
      // 始终在右侧显示（ViewColumn.Beside 会在编辑器右侧创建新编辑器组）
      AICodingPanel.currentPanel._panel.reveal(vscode.ViewColumn.Beside, true);
      return;
    }
    
    // 创建新面板，固定在右侧
    // ViewColumn.Beside 会在当前编辑器右侧创建一个新的编辑器组
    const panel = vscode.window.createWebviewPanel(
      AICodingPanel.viewType,
      'AI Coding',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, // 固定在右侧且不抢焦点
      {
        enableScripts: true,
        retainContextWhenHidden: true, // 保持上下文，即使隐藏也不销毁
        localResourceRoots: [
          extensionUri,
          vscode.Uri.joinPath(extensionUri, 'media'),
          vscode.Uri.joinPath(extensionUri, 'node_modules')
        ]
      }
    );
    
    AICodingPanel.currentPanel = new AICodingPanel(panel, extensionUri);
  }
  
  private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri) {
    super(extensionUri);
    this._panel = panel;
    
    // 设置初始内容
    this._update();
    
    // 监听面板关闭
    this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
    
    // 监听消息
    this._panel.webview.onDidReceiveMessage(
      async (message) => {
        if (await this.handleGeminiMessage(message)) {
          return;
        }

        console.log('[Extension] Received legacy message:', message?.command);
        switch (message?.command) {
          case 'checkConnection':
            await this.handleCheckConnection();
            return;
          case 'previewDiff':
            await this.handlePreviewDiff();
            return;
          case 'applyDiff':
            await this.handleApplyDiff();
            return;
          case 'runBuild':
            await this.handleRunBuild();
            return;
          case 'rollback':
            await this.handleRollback();
            return;
          case 'sendChatMessage':
            console.log('[Extension] Handling chat message:', message?.message);
            await this.handleChatMessage(message?.message);
            return;
          case 'executeAction':
            await this.handleExecuteAction(message);
            return;
          case 'generateProjectSnapshot':
            await vscode.commands.executeCommand('aicoding.generateProjectSnapshot');
            return;
          default:
            console.warn('[Extension] Unknown legacy command:', message?.command);
        }
      },
      null,
      this._disposables
    );
    
    // 初始化时检查连接
    this.handleCheckConnection();
  }

  protected getWebview(): vscode.Webview | undefined {
    return this._panel?.webview;
  }
  
  private _update() {
    const webview = this._panel.webview;
    this._panel.webview.html = this.getHtmlForWebview(webview);
  }

  /**
   * 处理来自新版 Gemini Webview 的消息
   */
  private async handleGeminiMessage(message: unknown): Promise<boolean> {
    if (!message || typeof message !== 'object') {
      return false;
    }
    const payload = message as GeminiInboundMessage;
    if (!payload.type) {
      return false;
    }

    console.log('[GeminiBridge] 收到 Webview 消息:', payload.type);
    switch (payload.type) {
      case 'webviewReady':
      case 'WEBVIEW_INITIALIZED':
      case 'INITIALIZE_CHAT':
        await this.sendGeminiBootstrapState();
        return true;
      case 'CHAT_INPUT_SUBMITTED':
        await this.handleGeminiChatInput(payload as GeminiChatInputMessage);
        return true;
      case 'FILTER_TIP_CARDS':
        await this._panel.webview.postMessage({
          type: 'FILTER_TIP_CARDS_COMPLETED',
          tipsContentId: []
        });
        return true;
      case 'FILTER_TIP_CARDS_COMPLETED':
      case 'GET_CHAT_HISTORY_RESUME':
      case 'CHAT_INITIALIZED':
        // No-op friendly ACK
        return true;
      case 'READY_STATE_CHANGED':
        // Ignore echoes from the webview itself
        return true;
      case 'CANCEL_CHAT_REQUEST':
        await this.handleCancelChatRequest();
        return true;
      case 'GENERATE_PROJECT_SNAPSHOT':
        await this.handleGenerateProjectSnapshotRequest();
        return true;
      case 'UI_SECTION_SELECTED':
        this.handleSectionSelected(payload as GeminiSectionSelectedMessage);
        return true;
      case 'APPLY_WORKSPACE_CHANGE':
        await this.handleApplyWorkspaceChange(payload as GeminiApplyWorkspaceChangeMessage);
        return true;
      case 'REJECT_WORKSPACE_CHANGE':
        await this.handleRejectWorkspaceChange(payload as GeminiApplyWorkspaceChangeMessage);
        return true;
      case 'OPEN_FILE_IN_EDITOR':
        await this.handleOpenFileInEditor(payload as GeminiOpenFileMessage);
        return true;
      case 'LOAD_MOCK_HISTORY':
        this.sendMockHistorySample();
        return true;
      case 'EXECUTE_ACTION':
        await this.handleExecuteAction(payload);
        return true;
      default:
        console.warn('[GeminiBridge] 暂未处理的消息类型:', payload.type);
        return true;
    }
  }

  private async sendGeminiBootstrapState() {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    const workspaceUri =
      workspaceFolder?.uri.toString() ?? 'file:///local-workspace';

    await this._panel.webview.postMessage({
      type: 'READY_STATE_CHANGED',
      state: {
        isChecking: false,
        isLoggedIn: true,
        isProjectConfigured: true,
        isLicensed: true,
        isApiEnabled: true,
        isSubscriptionRequired: false,
        isTierAvailable: true,
        isTierResolved: true
      },
      tips: ['LOCAL_PREVIEW_TIP']
    });

    await this._panel.webview.postMessage({
      type: 'INITIALIZE_CHAT_COMPLETE',
      history: [],
      releaseNotesMarkdown: '',
      workspaceRootUri: workspaceUri
    });

    await this.postWorkspaceContext();
    await this._panel.webview.postMessage({
      type: 'WORKSPACE_SNAPSHOT_UPDATED',
      summaryHtml: '<p>尚未生成项目快照。点击“生成快照”以刷新上下文。</p>',
      snapshot: null,
      body: {
        summaryHtml: '<p>尚未生成项目快照。点击“生成快照”以刷新上下文。</p>',
        snapshot: null
      }
    });
    await this._panel.webview.postMessage({
      type: 'TIP_CARDS_UPDATED',
      tips: [
        '描述你正在编辑的文件和目的，可获得更精准建议。',
        '需要生成 diff 时请指定目标文件路径。',
        '可以要求 AI 运行 npm/test/build 命令并查看输出。'
      ],
      body: {
        tips: [
          '描述你正在编辑的文件和目的，可获得更精准建议。',
          '需要生成 diff 时请指定目标文件路径。',
          '可以要求 AI 运行 npm/test/build 命令并查看输出。'
        ]
      }
    });
    await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY_ENDED');
  }

  private async postWorkspaceContext() {
    const folders =
      vscode.workspace.workspaceFolders?.map((folder) => folder.uri.toString()) ??
      [];
    if (folders.length > 0) {
      await this._panel.webview.postMessage({
        type: 'WORKSPACE_FOLDERS_UPDATED',
        folders
      });
    }

    try {
      const files = await vscode.workspace.findFiles('**/*', '**/.git/**', 200);
      const summaries = files.slice(0, 10).map((file) => {
        return {
          uri: file.toString(),
          path: vscode.workspace.asRelativePath(file, false)
        };
      });
      await this._panel.webview.postMessage({
        type: 'WORKSPACE_FILES_UPDATED',
        files: summaries,
        body: { files: summaries }
      });
    } catch (error) {
      console.warn('[GeminiBridge] 无法读取工作区文件:', error);
    }
  }

  private async notifyChatNotImplemented() {
    await this._panel.webview.postMessage({
      type: 'SUBMIT_CHAT_INPUT_FAILED',
      errorMessage:
        '当前扩展仍在集成本地 Agent，暂不支持直接在此界面发送对话。'
    });
  }

  private generateChatSectionId(): string {
    return `local-${this.nextChatSectionCounter++}`;
  }

  private createUserHistoryItem(
    chatSectionId: string,
    text: string
  ): GeminiHistoryItem {
    return {
      id: `user-${chatSectionId}-${Date.now()}`,
      entity: 'USER',
      markdownText: text,
      chatSectionId,
      timestamp: new Date().toISOString()
    };
  }

  private createSystemHistoryItem(chatSectionId: string): GeminiHistoryItem {
    return {
      id: `system-${chatSectionId}-${Date.now()}`,
      entity: 'SYSTEM',
      markdownText: '',
      chatSectionId,
      timestamp: new Date().toISOString(),
      agentMessages: []
    };
  }

  private async handleGeminiChatInput(
    message: GeminiChatInputMessage
  ): Promise<void> {
    const userInput = (message.input ?? '').trim();
    if (!userInput) {
      await this._panel.webview.postMessage({
        type: 'SUBMIT_CHAT_INPUT_FAILED',
        errorMessage: '请输入有效的指令。'
      });
      return;
    }

    // 取消之前的请求（如果有）
    if (this.currentChatAbortController) {
      this.currentChatAbortController.abort();
    }

    // 创建新的 AbortController
    this.currentChatAbortController = new AbortController();
    const abortSignal = this.currentChatAbortController.signal;

    const chatSectionId =
      (message.chatSectionId ?? '').trim() || this.generateChatSectionId();
    this.currentChatSectionId = chatSectionId;

    const userItem = this.createUserHistoryItem(chatSectionId, userInput);
    this.geminiHistory.push(userItem);

    const systemItem = this.createSystemHistoryItem(chatSectionId);
    this.geminiHistory.push(systemItem);

    await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');

    const traceId = this.generateTraceId();
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    let fullResponse = '';

    try {
      for await (const event of localService.chatStream({
        message: userInput,
        traceId,
        workspaceRoot
      }, abortSignal)) {
        // 检查是否已取消
        if (abortSignal.aborted) {
          break;
        }

        // 【业务修复】处理事件对象，而不是直接使用 chunk
        if (event.type === 'content' && typeof event.data === 'string') {
          fullResponse += event.data;
        } else if (event.type === 'content') {
          // 如果 event.data 不是字符串，记录错误
          console.error('[Panel] ⚠️【业务修复】event.data 不是字符串！', {
            eventType: event.type,
            eventDataType: typeof event.data,
            eventData: event.data,
            fullEvent: event
          });
          // 尝试转换为字符串
          const contentData = typeof event.data === 'string' 
            ? event.data 
            : (typeof event.data === 'object' && event.data !== null
                ? JSON.stringify(event.data)
                : String(event.data || ''));
          fullResponse += contentData;
        }
        
        systemItem.markdownText = fullResponse;
        
        // 在流式输出过程中也尝试提取 workspaceChange（如果已经有完整的 diff 块）
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        const workspaceChange = extractWorkspaceChange(fullResponse, workspaceRoot);
        if (workspaceChange) {
          (systemItem as any).workspaceChange = workspaceChange;
          // 确保 ideContext 存在
          if (!(systemItem as any).ideContext) {
            (systemItem as any).ideContext = {
              currentFile: { path: '' },
              otherFiles: [],
              snippets: []
            };
          }
        }
        
        systemItem.agentMessages = [
          {
            id: traceId,
            markdownText: fullResponse,
            traceId
          }
        ];
        await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');
      }

      // 流式输出结束，发送最后一次更新
      if (!abortSignal.aborted && fullResponse) {
        systemItem.markdownText = fullResponse;
        
        // 提取 workspaceChange 元数据（从 diff 块中）
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        const workspaceChange = extractWorkspaceChange(fullResponse, workspaceRoot);
        
        // workspaceChange 应该直接放在 historyItem 上，而不是 agentMessages 中
        if (workspaceChange) {
          (systemItem as any).workspaceChange = workspaceChange;
          // 添加 ideContext（Gemini webview 需要这个来显示 diff 预览）
          (systemItem as any).ideContext = {
            currentFile: { path: '' },
            otherFiles: [],
            snippets: []
          };
        }
        
        systemItem.agentMessages = [
          {
            id: traceId,
            markdownText: fullResponse,
            traceId
          }
        ];
        
        await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');
      }

      // 如果被取消，标记为已取消
      if (abortSignal.aborted) {
        systemItem.isCancelledRequest = true;
        systemItem.markdownText = fullResponse || '';
        await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY_ENDED');
        // 等待一小段时间确保 STREAM_CHAT_HISTORY_ENDED 被处理
        await new Promise(resolve => setTimeout(resolve, 50));
        // 发送完成消息以停止工作状态
        await this._panel.webview.postMessage({
          type: 'GET_CHAT_HISTORY_COMPLETE',
          history: this.geminiHistory,
          errorMessage: undefined,
          errorMessageIsWarning: false,
          errorActions: []
        });
        console.log('[GeminiBridge] 已发送 GET_CHAT_HISTORY_COMPLETE (取消)');
      } else {
        systemItem.status = {
          state: 'completed',
          timestamp: new Date().toISOString()
        };
        
        // 最终更新：确保 workspaceChange 元数据已设置
        if (fullResponse) {
          const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
          const workspaceChange = extractWorkspaceChange(fullResponse, workspaceRoot);
          
          if (workspaceChange) {
            (systemItem as any).workspaceChange = workspaceChange;
            // 确保 ideContext 存在
            if (!(systemItem as any).ideContext) {
              (systemItem as any).ideContext = {
                currentFile: { path: '' },
                otherFiles: [],
                snippets: []
              };
            }
          }
        }
        
        await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY_ENDED');
        // 等待一小段时间确保 STREAM_CHAT_HISTORY_ENDED 被处理
        await new Promise(resolve => setTimeout(resolve, 50));
        // 发送完成消息以停止工作状态
        await this._panel.webview.postMessage({
          type: 'GET_CHAT_HISTORY_COMPLETE',
          history: this.geminiHistory,
          errorMessage: undefined,
          errorMessageIsWarning: false,
          errorActions: []
        });
        console.log('[GeminiBridge] 已发送 GET_CHAT_HISTORY_COMPLETE (完成)');
      }
    } catch (error: any) {
      // 如果是取消错误，不显示错误消息
      if (abortSignal.aborted) {
        systemItem.isCancelledRequest = true;
        systemItem.markdownText = fullResponse || '';
        await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY_ENDED');
        // 发送完成消息以停止工作状态
        await this._panel.webview.postMessage({
          type: 'GET_CHAT_HISTORY_COMPLETE',
          history: this.geminiHistory
        });
      } else {
        const errorMessage = error?.message ?? '对话失败，请稍后重试。';
        systemItem.agentRequestError = errorMessage;
        await this._panel.webview.postMessage({
          type: 'SUBMIT_CHAT_INPUT_FAILED',
          errorMessage
        });
        await this.emitGeminiHistoryUpdate(
          'STREAM_CHAT_HISTORY_ENDED',
          errorMessage
        );
        // 等待一小段时间确保 STREAM_CHAT_HISTORY_ENDED 被处理
        await new Promise(resolve => setTimeout(resolve, 50));
        // 发送完成消息以停止工作状态（即使有错误）
        await this._panel.webview.postMessage({
          type: 'GET_CHAT_HISTORY_COMPLETE',
          history: this.geminiHistory,
          errorMessage,
          errorMessageIsWarning: false,
          errorActions: []
        });
        console.log('[GeminiBridge] 已发送 GET_CHAT_HISTORY_COMPLETE (错误)');
      }
    } finally {
      // 清理：只有当当前控制器仍然是这个请求的控制器时才清理
      // 如果已经被新的请求替换，则不清理
      if (this.currentChatAbortController?.signal === abortSignal) {
        this.currentChatAbortController = null;
        this.currentChatSectionId = null;
      }
    }
  }

  private async handleCancelChatRequest(): Promise<void> {
    if (this.currentChatAbortController && this.currentChatSectionId) {
      console.log('[GeminiBridge] 取消聊天请求:', this.currentChatSectionId);
      
      // 取消请求
      this.currentChatAbortController.abort();
      
      // 更新历史记录，标记为已取消
      const systemItem = this.geminiHistory.find(
        (item) =>
          item.chatSectionId === this.currentChatSectionId &&
          item.entity === 'SYSTEM'
      );
      
      if (systemItem) {
        systemItem.isCancelledRequest = true;
        await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY_ENDED');
        // 等待一小段时间确保 STREAM_CHAT_HISTORY_ENDED 被处理
        await new Promise(resolve => setTimeout(resolve, 50));
        // 发送完成消息以停止工作状态
        await this._panel.webview.postMessage({
          type: 'GET_CHAT_HISTORY_COMPLETE',
          history: this.geminiHistory,
          errorMessage: undefined,
          errorMessageIsWarning: false,
          errorActions: []
        });
        console.log('[GeminiBridge] 已发送 GET_CHAT_HISTORY_COMPLETE (取消请求)');
      }
      
      // 清理
      this.currentChatAbortController = null;
      this.currentChatSectionId = null;
    } else {
      console.warn('[GeminiBridge] 收到取消请求，但没有活动的聊天请求');
    }
  }

  private async handleGenerateProjectSnapshotRequest(): Promise<void> {
    await vscode.commands.executeCommand('aicoding.generateProjectSnapshot');
  }

  private handleSectionSelected(message: GeminiSectionSelectedMessage): void {
    console.log('[GeminiBridge] Section selected:', message.sectionId);
  }

  private async handleApplyWorkspaceChange(
    message: GeminiApplyWorkspaceChangeMessage
  ): Promise<void> {
    const files = message.files ?? [];
    if (files.length === 0) {
      return;
    }

    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
      vscode.window.showErrorMessage('无法应用更改：未找到工作区。');
      return;
    }

    // 调试：检查接收到的文件数据
    console.log('[Panel] 接收到的文件数据:', files.map(f => ({
      filePath: f.filePath,
      hasNewText: !!f.newText,
      newTextLength: f.newText?.length || 0,
      newTextPreview: f.newText?.substring(0, 100) || 'N/A'
    })));

    // 使用统一的前置任务验证
    const { validateBeforeSave, formatValidationMessage } = await import('../utils/preSaveValidator');
    
    // 执行完整的前置任务验证
    const validationResult = await validateBeforeSave(
      files.map(f => ({ filePath: f.filePath, newText: f.newText })),
      workspaceRoot
    );
    
    // 调试：检查验证后的内容
    console.log('[Panel] 验证后的文件内容:', validationResult.fileInfos.map(f => ({
      relativePath: f.relativePath,
      operation: f.operation,
      hasContent: !!f.content,
      contentLength: f.content?.length || 0,
      contentPreview: f.content?.substring(0, 100) || 'N/A'
    })));
    
    // 如果有错误，直接返回
    if (!validationResult.valid) {
      const errorMsg = formatValidationMessage(validationResult);
      vscode.window.showErrorMessage(errorMsg);
      this.postActionLog(`前置验证失败：\n${errorMsg}`, 'error');
      await this._panel.webview.postMessage({
        type: 'WORKSPACE_CHANGE_APPLIED',
        success: false,
        chatSectionId: message.chatSectionId,
        errorMessage: errorMsg
      });
      return;
    }
    
    // 构建文件列表（用于显示和后续处理）
    const fileList = validationResult.fileInfos.map(fileInfo => ({
      relativePath: fileInfo.relativePath,
      absolutePath: fileInfo.absolutePath,
      dirPath: fileInfo.dirPath,
      fileExists: fileInfo.operation === 'modify',
      op: fileInfo.operation === 'modify' ? '更新' : '创建'
    }));
    
    // 记录验证结果
    console.log(`[Panel] 前置验证通过:`, {
      fileCount: validationResult.fileInfos.length,
      createCount: validationResult.fileInfos.filter(f => f.operation === 'create').length,
      modifyCount: validationResult.fileInfos.filter(f => f.operation === 'modify').length,
      missingDirs: validationResult.missingDirs.length,
      warnings: validationResult.warnings.length
    });

    // 移除确认对话框，直接保存
    // 如果需要确认，可以在这里添加配置选项

    // 构建变更列表（使用验证结果）
    const changes = validationResult.fileInfos.map((fileInfo) => {
      // 调试：检查每个变更的内容
      console.log(`[Panel] 构建变更: ${fileInfo.relativePath}`, {
        operation: fileInfo.operation,
        contentLength: fileInfo.content?.length || 0,
        contentPreview: fileInfo.content?.substring(0, 200) || 'N/A'
      });
      
      return {
        op: fileInfo.operation,
        path: fileInfo.relativePath,
        content: fileInfo.content
      };
    });

    try {
      const response = await localService.applyDiff({
        changes,
        atomic: true,
        createSnapshot: true,
        traceId: this.generateTraceId(),
        workspaceRoot: workspaceRoot
      });

      // 检查是否有冲突或错误
      if (response.conflicts && response.conflicts.length > 0) {
        const errorMsg = `保存失败，存在冲突：\n${response.conflicts.join('\n')}`;
        vscode.window.showErrorMessage(errorMsg);
        this.postActionLog(errorMsg, 'error');
        await this._panel.webview.postMessage({
          type: 'WORKSPACE_CHANGE_APPLIED',
          success: false,
          chatSectionId: message.chatSectionId,
          errorMessage: errorMsg
        });
        return;
      }
      
      // 检查是否有冲突（这是严重错误，不应该继续）
      if (response.conflicts && response.conflicts.length > 0) {
        const conflictMsg = `❌ 文件操作失败：\n${response.conflicts.join('\n')}`;
        vscode.window.showErrorMessage(conflictMsg);
        this.postActionLog(conflictMsg, 'error');
        console.error('[Panel] 后端冲突:', response.conflicts);
        
        // 如果有冲突，说明后端验证失败，文件可能没有真正创建
        // 直接返回，不进行前端验证
        await this._panel.webview.postMessage({
          type: 'WORKSPACE_CHANGE_APPLIED',
          success: false,
          chatSectionId: message.chatSectionId,
          errorMessage: conflictMsg
        });
        return;
      }
      
      // 检查是否有警告（可能包含验证失败信息）
      if (response.warnings && response.warnings.length > 0) {
        const warningMsg = `警告：\n${response.warnings.join('\n')}`;
        vscode.window.showWarningMessage(warningMsg);
        this.postActionLog(warningMsg, 'error');
        console.warn('[Panel] 后端警告:', response.warnings);
      }

      // 如果后端返回的 applied 为空，说明所有文件都验证失败了
      if (response.applied.length === 0) {
        const errorMsg = '所有文件操作都失败了。请检查后端日志。';
        vscode.window.showErrorMessage(errorMsg);
        this.postActionLog(errorMsg, 'error');
        await this._panel.webview.postMessage({
          type: 'WORKSPACE_CHANGE_APPLIED',
          success: false,
          chatSectionId: message.chatSectionId,
          errorMessage: errorMsg
        });
        return;
      }
      
      // 验证文件是否真的被创建/更新
      const savedFiles: string[] = [];
      const failedFiles: string[] = [];
      
      // 记录响应信息用于调试
      console.log(`[Panel] applyDiff 响应:`, {
        applied: response.applied,
        conflicts: response.conflicts,
        warnings: response.warnings,
        snapshotId: response.snapshotId
      });
      
      // 导入路径工具函数（用于验证）
      const { resolveFilePath } = await import('../utils/pathUtils');
      
      // 导入诊断工具
      const { diagnoseFileOperation, formatDiagnosticResult } = await import('../utils/fileDiagnostics');
      
      for (const appliedFile of response.applied) {
        const fileInfo = fileList.find(f => f.relativePath === appliedFile.path);
        if (fileInfo) {
          // 优先使用后端返回的完整路径（如果存在），否则使用前端解析的路径
          const backendFullPath = appliedFile.fullPath;
          const frontendResolvedPath = resolveFilePath(appliedFile.path, workspaceRoot);
          const resolvedPath = backendFullPath || frontendResolvedPath;
          
          // 记录路径信息用于调试
          console.log(`[Panel] 验证文件路径:`, {
            relativePath: appliedFile.path,
            backendFullPath: backendFullPath || '未提供',
            frontendResolvedPath,
            resolvedPath,
            workspaceRoot,
            fileInfoAbsolutePath: fileInfo.absolutePath,
            pathMatch: backendFullPath ? (path.normalize(backendFullPath) === path.normalize(frontendResolvedPath)) : '未知'
          });
          
          // 如果后端提供了路径且与前端不一致，记录警告
          if (backendFullPath && path.normalize(backendFullPath) !== path.normalize(frontendResolvedPath)) {
            console.warn(`[Panel] 路径不一致！后端: ${backendFullPath}, 前端: ${frontendResolvedPath}`);
            this.postActionLog(`路径不一致：后端使用 ${backendFullPath}，前端使用 ${frontendResolvedPath}`, 'error');
          }
          
          // 等待文件系统操作完成（增加等待时间，Windows 可能需要更长时间）
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          // 尝试多种方式验证文件是否存在
          let exists = false;
          let fileStats: fs.Stats | null = null;
          
          // 方式1: 使用 fs.existsSync
          exists = fs.existsSync(resolvedPath);
          
          // 方式2: 如果第一次检查失败，尝试使用 fs.statSync
          if (!exists) {
            try {
              fileStats = fs.statSync(resolvedPath);
              exists = fileStats.isFile();
            } catch (statError) {
              // 文件不存在
              exists = false;
            }
          } else {
            // 如果 existsSync 返回 true，再次验证是否是文件
            try {
              fileStats = fs.statSync(resolvedPath);
              exists = fileStats.isFile();
            } catch (statError) {
              exists = false;
            }
          }
          
          // 如果还是不存在，再等待一次
          if (!exists) {
            await new Promise(resolve => setTimeout(resolve, 500));
            exists = fs.existsSync(resolvedPath);
            if (exists) {
              try {
                fileStats = fs.statSync(resolvedPath);
                exists = fileStats.isFile();
              } catch {
                exists = false;
              }
            }
          }
          
          if (exists && fileStats) {
            savedFiles.push(`${appliedFile.path} (${resolvedPath}, ${fileStats.size} bytes)`);
            console.log(`[Panel] 文件验证成功: ${resolvedPath}, 大小: ${fileStats.size} bytes`);
          } else {
            // 文件不存在，执行自动诊断
            console.log(`[Panel] 文件验证失败，开始自动诊断: ${appliedFile.path}`);
            const diagnosticResult = await diagnoseFileOperation(
              appliedFile.path,
              workspaceRoot,
              response
            );
            
            // 记录诊断结果（详细展开）
            const diagnosticMessage = formatDiagnosticResult(diagnosticResult);
            this.postActionLog(diagnosticMessage, 'error');
            
            // 详细输出诊断结果到控制台（完整展开所有数组）
            console.error(`[Panel] 诊断结果详情:`, {
              success: diagnosticResult.success,
              fileExists: diagnosticResult.fileExists,
              issues: [...diagnosticResult.issues], // 展开数组
              suggestions: [...diagnosticResult.suggestions], // 展开数组
              details: {
                relativePath: diagnosticResult.details.relativePath,
                resolvedPath: diagnosticResult.details.resolvedPath,
                workspaceRoot: diagnosticResult.details.workspaceRoot,
                backendPath: diagnosticResult.details.backendPath,
                pathMatch: diagnosticResult.details.pathMatch,
                fileStats: diagnosticResult.details.fileStats ? {
                  size: diagnosticResult.details.fileStats.size,
                  isFile: diagnosticResult.details.fileStats.isFile(),
                  mtime: diagnosticResult.details.fileStats.mtime.toISOString()
                } : null,
                permissions: diagnosticResult.details.permissions
              }
            });
            
            // 单独输出问题和建议，方便查看
            console.error(`[Panel] 诊断问题列表:`, diagnosticResult.issues);
            console.error(`[Panel] 诊断建议列表:`, diagnosticResult.suggestions);
            
            // 构建用户友好的错误消息
            let errorMessage = `文件操作失败：${appliedFile.path}\n\n`;
            if (diagnosticResult.issues.length > 0) {
              errorMessage += `发现的问题：\n${diagnosticResult.issues.map((issue, i) => `  ${i + 1}. ${issue}`).join('\n')}\n\n`;
            }
            if (diagnosticResult.suggestions.length > 0) {
              errorMessage += `建议：\n${diagnosticResult.suggestions.map((suggestion, i) => `  ${i + 1}. ${suggestion}`).join('\n')}\n\n`;
            }
            errorMessage += `完整诊断报告已输出到"AI Coding"输出通道。`;
            
            failedFiles.push(`${appliedFile.path} (文件未找到)`);
            
            // 显示详细的诊断信息
            vscode.window.showErrorMessage(
              errorMessage,
              '查看完整报告'
            ).then(choice => {
              if (choice === '查看完整报告') {
                // 在输出通道中显示完整诊断报告
                this.postActionLog(diagnosticMessage, 'error');
                vscode.window.showInformationMessage('诊断报告已输出到"AI Coding"输出通道，请查看输出面板。');
              }
            });
          }
        } else {
          failedFiles.push(`${appliedFile.path} (无法找到文件信息)`);
          this.postActionLog(`无法找到文件信息: ${appliedFile.path}`, 'error');
          console.error(`[Panel] 无法找到文件信息:`, appliedFile.path);
        }
      }

      // 显示详细成功消息
      if (savedFiles.length > 0) {
        const fileListMsg = savedFiles.length <= 3 
          ? savedFiles.join('\n')
          : `${savedFiles.slice(0, 3).join('\n')}\n... 还有 ${savedFiles.length - 3} 个文件`;
        
        const successMsg = `✅ 已成功保存 ${savedFiles.length} 个文件：\n${fileListMsg}`;
        vscode.window.showInformationMessage(successMsg);
        
        // 在输出通道中显示完整列表
        this.postActionLog(`已成功保存 ${savedFiles.length} 个文件：\n${savedFiles.join('\n')}`, 'info');
        
        // 刷新已打开的文件（重新加载内容）
        for (const appliedFile of response.applied) {
          const fileInfo = fileList.find(f => f.relativePath === appliedFile.path);
          if (fileInfo) {
            const resolvedPath = resolveFilePath(appliedFile.path, workspaceRoot);
            try {
              // 检查文件是否已打开
              const uri = vscode.Uri.file(resolvedPath);
              const openDocument = vscode.workspace.textDocuments.find(doc => doc.uri.fsPath === resolvedPath);
              
              if (openDocument) {
                // 文件已打开，重新加载
                await vscode.workspace.openTextDocument(uri);
                // 重新显示文档以刷新内容
                await vscode.window.showTextDocument(uri, { preview: false });
                this.postActionLog(`已刷新文件：${appliedFile.path}`, 'info');
              }
            } catch (reloadError: any) {
              // 刷新失败不影响主流程，只记录日志
              this.postActionLog(`刷新文件失败：${appliedFile.path}, ${reloadError.message}`, 'error');
            }
          }
        }
        
        // 刷新文件资源管理器
        vscode.commands.executeCommand('workbench.files.action.refreshFilesExplorer');
      }
      
      if (failedFiles.length > 0) {
        vscode.window.showWarningMessage(`⚠️ ${failedFiles.length} 个文件保存失败：\n${failedFiles.join('\n')}`);
        this.postActionLog(`保存失败的文件：\n${failedFiles.join('\n')}`, 'error');
      }

      if (response.snapshotId) {
        this.postActionLog(`快照 ID: ${response.snapshotId}`, 'info');
      }

      this.markWorkspaceChangeAsApplied(message.chatSectionId, files);

      await this._panel.webview.postMessage({
        type: 'WORKSPACE_CHANGE_APPLIED',
        success: true,
        chatSectionId: message.chatSectionId,
        files: files.map((file) => file.filePath)
      });
    } catch (error: any) {
      const errorMessage = error?.message ?? '应用更改失败';
      vscode.window.showErrorMessage(errorMessage);
      this.postActionLog(`应用更改失败: ${errorMessage}`, 'error');
      await this._panel.webview.postMessage({
        type: 'WORKSPACE_CHANGE_APPLIED',
        success: false,
        chatSectionId: message.chatSectionId,
        errorMessage
      });
    }
  }

  private sendMockHistorySample(): void {
    const sampleHistory = this.buildMockHistorySample();
    this.geminiHistory = sampleHistory;
    this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');
    this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY_ENDED');
    this._panel.webview.postMessage({
      type: 'GET_CHAT_HISTORY_COMPLETE',
      history: this.geminiHistory
    });
  }

  private buildMockHistorySample(): GeminiHistoryItem[] {
    const now = new Date().toISOString();
    const chatSectionId = 'mock-1';
    const diffContent = `diff --git a/src/utils/greeter.ts b/src/utils/greeter.ts
index 0000000..1111111 100644
--- a/src/utils/greeter.ts
+++ b/src/utils/greeter.ts
@@
-export function greet() {
-  return 'Hello';
-}
+export function greet(name: string) {
+  return \`Hello, \${name}!\`;
+}
`;
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const workspaceChange = extractWorkspaceChange(diffContent, workspaceRoot) ?? {
      files: [
        {
          filePath: 'src/utils/greeter.ts',
          newText: `export function greet(name: string) {
  return \`Hello, \${name}!\`;
}
`,
          language: 'typescript'
        }
      ]
    };

    return [
      {
        id: `user-${chatSectionId}`,
        chatSectionId,
        entity: 'USER',
        markdownText: '请帮我改进 `src/utils/greeter.ts`，让 greet 函数支持传入名字。',
        timestamp: now
      },
      {
        id: `system-${chatSectionId}`,
        chatSectionId,
        entity: 'SYSTEM',
        markdownText: '已根据你的需求生成以下更改：',
        timestamp: now,
        workspaceChange
      }
    ];
  }

  private markWorkspaceChangeAsApplied(
    chatSectionId: string | undefined | null,
    files: WorkspaceChangeFile[]
  ): void {
    if (!chatSectionId) {
      return;
    }

    const systemItem = this.geminiHistory.find(
      (item) => item.chatSectionId === chatSectionId && item.entity === 'SYSTEM'
    );
    if (!systemItem || !(systemItem as any).workspaceChange) {
      return;
    }

    const workspaceChange = (systemItem as any).workspaceChange as { files: WorkspaceChangeFile[] };
    workspaceChange.files = workspaceChange.files.map((file) => {
      const matched = files.find((f) => f.filePath === file.filePath);
      if (matched) {
        return {
          ...file,
          accepted: true
        };
      }
      return file;
    });

    this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');
  }

  private markWorkspaceChangeAsRejected(
    chatSectionId: string,
    files: WorkspaceChangeFile[]
  ): void {
    const systemItem = this.geminiHistory.find(
      (item) => item.chatSectionId === chatSectionId && item.entity === 'SYSTEM'
    );
    if (!systemItem || !(systemItem as any).workspaceChange) {
      return;
    }
    const workspaceChange = (systemItem as any).workspaceChange as { files: WorkspaceChangeFile[] };
    workspaceChange.files = workspaceChange.files.map((file) => {
      const matched = files.find((f) => f.filePath === file.filePath);
      if (matched) {
        return {
          ...file,
          rejected: true,
          accepted: false
        };
      }
      return file;
    });
    this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');
  }

  private async handleRejectWorkspaceChange(
    message: GeminiApplyWorkspaceChangeMessage
  ): Promise<void> {
    const files = message.files ?? [];
    if (!message.chatSectionId || files.length === 0) {
      return;
    }
    this.markWorkspaceChangeAsRejected(message.chatSectionId, files);
    this.postActionLog(`已拒绝 ${files.length} 个文件的更改`, 'info');
    await this._panel.webview.postMessage({
      type: 'WORKSPACE_CHANGE_REJECTED',
      success: false,
      chatSectionId: message.chatSectionId,
      files: files.map((file) => file.filePath),
      errorMessage: '已拒绝变更'
    });
  }

  private async handleOpenFileInEditor(message: GeminiOpenFileMessage): Promise<void> {
    const filePath = message.filePath?.replace(/^[\\/]/, '');
    if (!filePath) {
      vscode.window.showWarningMessage('无法打开文件：文件路径为空');
      return;
    }
    
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
      vscode.window.showWarningMessage('无法打开文件：未找到工作区');
      return;
    }
    
    const fullPath = path.join(workspaceRoot, filePath);
    
    // 检查文件是否存在
    if (!fs.existsSync(fullPath)) {
      const errorMsg = `文件不存在：\n相对路径：${filePath}\n完整路径：${fullPath}\n工作区：${workspaceRoot}`;
      vscode.window.showErrorMessage(errorMsg);
      this.postActionLog(errorMsg, 'error');
      return;
    }
    
    try {
      const document = await vscode.workspace.openTextDocument(fullPath);
      await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
      this.postActionLog(`已打开文件：${fullPath}`, 'info');
    } catch (error: any) {
      const errorMsg = `无法打开文件 ${filePath}：${error?.message ?? '未知错误'}\n完整路径：${fullPath}`;
      vscode.window.showErrorMessage(errorMsg);
      this.postActionLog(errorMsg, 'error');
    }
  }

  private postActionLog(message: string, level: 'info' | 'error' = 'info'): void {
    const entry = {
      id: this.generateTraceId(),
      message,
      level,
      timestamp: new Date().toISOString()
    };
    this._panel.webview.postMessage({
      type: 'ACTION_LOG_APPEND',
      entry,
      body: { entry }
    });
  }

  private async emitGeminiHistoryUpdate(
    type: 'STREAM_CHAT_HISTORY' | 'STREAM_CHAT_HISTORY_ENDED',
    errorMessage?: string
  ) {
    await this._panel.webview.postMessage({
      type,
      history: this.geminiHistory,
      errorMessage
    });
  }
  
  private async handlePreviewDiff() {
    try {
      const response = await localService.previewDiff({
        changes: [
          { op: 'create', path: 'test.txt', content: 'Hello, AI Coding!' }
        ],
        traceId: this.generateTraceId()
      });
      
      this._panel.webview.postMessage({
        command: 'updateOutput',
        text: `预览完成:\n- 文件数: ${response.preview.length}\n- 冲突数: ${response.conflicts.length}\n\n${JSON.stringify(response, null, 2)}`
      });
    } catch (error: any) {
      this._panel.webview.postMessage({
        command: 'updateOutput',
        text: `错误: ${error.message}`
      });
    }
  }
  
  private async handleApplyDiff() {
    try {
      const response = await localService.applyDiff({
        changes: [
          { op: 'create', path: 'test.txt', content: 'Hello, AI Coding!' }
        ],
        atomic: true,
        createSnapshot: true,
        traceId: this.generateTraceId()
      });
      
      this._panel.webview.postMessage({
        command: 'updateOutput',
        text: `应用成功:\n- 文件数: ${response.applied.length}\n- 快照ID: ${response.snapshotId}\n\n${JSON.stringify(response, null, 2)}`
      });
    } catch (error: any) {
      this._panel.webview.postMessage({
        command: 'updateOutput',
        text: `错误: ${error.message}`
      });
    }
  }
  
  private async handleRunBuild() {
    try {
      const response = await localService.executeCommand({
        cmd: 'node',
        args: ['--version'],
        traceId: this.generateTraceId()
      });
      
      this._panel.webview.postMessage({
        command: 'updateOutput',
        text: `执行完成:\n- 退出码: ${response.exitCode}\n- 耗时: ${response.durationMs}ms\n- 输出:\n${response.stdout}`
      });
    } catch (error: any) {
      this._panel.webview.postMessage({
        command: 'updateOutput',
        text: `错误: ${error.message}`
      });
    }
  }
  
  
  private async handleRollback() {
    try {
      // 这里需要快照ID，暂时使用示例
      this._panel.webview.postMessage({
        command: 'updateOutput',
        text: '回滚功能需要快照ID，请在命令面板中使用"AI Coding: 回滚"命令'
      });
    } catch (error: any) {
      this._panel.webview.postMessage({
        command: 'updateOutput',
        text: `错误: ${error.message}`
      });
    }
  }
  
  
  public dispose() {
    AICodingPanel.currentPanel = undefined;
    this._panel.dispose();
    while (this._disposables.length) {
      const x = this._disposables.pop();
      if (x) {
        x.dispose();
      }
    }
  }
}

type GeminiHistoryItem = Record<string, unknown> & {
  chatSectionId: string;
  entity: string;
  markdownText: string;
};

type GeminiChatInputMessage = {
  type: 'CHAT_INPUT_SUBMITTED';
  input: string;
  chatSectionId?: string;
};

type GeminiInboundMessage = { type: string; [key: string]: any };

type GeminiApplyWorkspaceChangeMessage = GeminiInboundMessage & {
  type: 'APPLY_WORKSPACE_CHANGE';
  chatSectionId?: string;
  files?: WorkspaceChangeFile[];
};

type GeminiSectionSelectedMessage = GeminiInboundMessage & {
  type: 'UI_SECTION_SELECTED';
  sectionId?: string;
};

type GeminiOpenFileMessage = GeminiInboundMessage & {
  type: 'OPEN_FILE_IN_EDITOR';
  filePath?: string;
};

