/**
 * AI Coding 侧边栏视图（WebviewView）
 * 固定在 VS Code 侧边栏，与代码编辑区域分离
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { localService, ProjectSnapshot } from '../communication/local-service';
import { WebviewBase } from './webviewBase';
import { extractWorkspaceChange, WorkspaceChangeFile } from './diffMetadataExtractor';
import { extractFileContentFromDiff } from '../utils/diffUtils';
import { resolveFilePath } from '../utils/pathUtils';

/**
 * 侧边栏 Webview 管理器（继承 WebviewBase）
 */
class SidebarWebviewManager extends WebviewBase {
  private _view?: vscode.WebviewView;
  private geminiHistory: GeminiHistoryItem[] = [];
  private nextChatSectionCounter = 1;
  private currentChatAbortController: AbortController | null = null;
  private currentChatSectionId: string | null = null;

  constructor(extensionUri: vscode.Uri, view: vscode.WebviewView) {
    super(extensionUri);
    this._view = view;
  }

  protected getWebview(): vscode.Webview | undefined {
    return this._view?.webview;
  }

  public setView(view: vscode.WebviewView) {
    this._view = view;
  }

  /**
   * 处理来自新版 Gemini Webview 的消息
   */
  public async handleGeminiMessage(message: unknown): Promise<boolean> {
    if (!message || typeof message !== 'object') {
      return false;
    }
    const payload = message as GeminiInboundMessage;
    if (!payload.type) {
      return false;
    }

    const webview = this.getWebview();
    if (!webview) {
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
        await webview.postMessage({
          type: 'FILTER_TIP_CARDS_COMPLETED',
          tipsContentId: []
        });
        return true;
      case 'FILTER_TIP_CARDS_COMPLETED':
      case 'GET_CHAT_HISTORY_RESUME':
      case 'CHAT_INITIALIZED':
        return true;
      case 'READY_STATE_CHANGED':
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
    const webview = this.getWebview();
    if (!webview) return;

    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    const workspaceUri = workspaceFolder?.uri.toString() ?? 'file:///local-workspace';

    await webview.postMessage({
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

    await webview.postMessage({
      type: 'INITIALIZE_CHAT_COMPLETE',
      history: [],
      releaseNotesMarkdown: '',
      workspaceRootUri: workspaceUri
    });

    await this.postWorkspaceContext();
    await webview.postMessage({
      type: 'WORKSPACE_SNAPSHOT_UPDATED',
      summaryHtml: '<p>尚未生成项目快照。点击"生成快照"以刷新上下文。</p>',
      snapshot: null,
      body: {
        summaryHtml: '<p>尚未生成项目快照。点击"生成快照"以刷新上下文。</p>',
        snapshot: null
      }
    });
    await webview.postMessage({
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
    const webview = this.getWebview();
    if (!webview) return;

    const folders = vscode.workspace.workspaceFolders?.map((folder) => folder.uri.toString()) ?? [];
    if (folders.length > 0) {
      await webview.postMessage({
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
      await webview.postMessage({
        type: 'WORKSPACE_FILES_UPDATED',
        files: summaries,
        body: { files: summaries }
      });
    } catch (error) {
      console.warn('[GeminiBridge] 无法读取工作区文件:', error);
    }
  }

  private generateChatSectionId(): string {
    return `local-${this.nextChatSectionCounter++}`;
  }

  private createUserHistoryItem(chatSectionId: string, text: string): GeminiHistoryItem {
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

  private async handleGeminiChatInput(message: GeminiChatInputMessage): Promise<void> {
    // 【溯源追踪】在方法入口处立即记录
    console.log('[Sidebar] 【溯源追踪】handleGeminiChatInput 被调用', {
      message,
      messageType: typeof message,
      messageKeys: message ? Object.keys(message) : [],
      callStack: new Error().stack
    });
    
    const webview = this.getWebview();
    if (!webview) {
      console.error('[Sidebar] 【溯源追踪】webview 不存在，退出');
      return;
    }

    const userInput = (message.input ?? '').trim();
    if (!userInput) {
      console.warn('[Sidebar] 收到空输入消息');
      await webview.postMessage({
        type: 'SUBMIT_CHAT_INPUT_FAILED',
        errorMessage: '请输入有效的指令。'
      });
      return;
    }
    
    console.log('[Sidebar] 【溯源追踪】收到用户输入', {
      inputLength: userInput.length,
      inputPreview: userInput.substring(0, 100),
      chatSectionId: message.chatSectionId,
      fullMessage: message
    });
    if (!userInput) {
      await webview.postMessage({
        type: 'SUBMIT_CHAT_INPUT_FAILED',
        errorMessage: '请输入有效的指令。'
      });
      return;
    }

    if (this.currentChatAbortController) {
      this.currentChatAbortController.abort();
    }

    this.currentChatAbortController = new AbortController();
    const abortSignal = this.currentChatAbortController.signal;

    const chatSectionId = (message.chatSectionId ?? '').trim() || this.generateChatSectionId();
    this.currentChatSectionId = chatSectionId;

    const userItem = this.createUserHistoryItem(chatSectionId, userInput);
    this.geminiHistory.push(userItem);

    const systemItem = this.createSystemHistoryItem(chatSectionId);
    this.geminiHistory.push(systemItem);
    
    // 【业务修复】记录 systemItem 创建时的初始状态
    console.log('[Sidebar] 【业务修复】创建 systemItem 并添加到 geminiHistory', {
      systemItemId: systemItem.id,
      systemItemMarkdownTextType: typeof systemItem.markdownText,
      systemItemMarkdownTextValue: systemItem.markdownText,
      systemItemMarkdownTextLength: typeof systemItem.markdownText === 'string' ? systemItem.markdownText.length : 0,
      geminiHistoryLength: this.geminiHistory.length,
      geminiHistoryLastItemId: this.geminiHistory[this.geminiHistory.length - 1]?.id,
      geminiHistoryLastItemMarkdownText: this.geminiHistory[this.geminiHistory.length - 1]?.markdownText
    });

    await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');

    const traceId = this.generateTraceId();
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const openFiles = await this.getOpenFilesInfo(workspaceRoot);
    
    // 转换历史记录为后端格式（排除当前正在处理的用户消息和系统消息）
    const history = this.geminiHistory
      .slice(0, -2) // 排除刚添加的userItem和systemItem
      .filter(item => item.entity === 'USER' || item.entity === 'ASSISTANT')
      .map(item => {
        let content = item.markdownText || '';
        // 如果markdownText为空，尝试从agentMessages获取
        if (!content && item.agentMessages && Array.isArray(item.agentMessages) && item.agentMessages.length > 0) {
          const firstMsg = item.agentMessages[0] as any;
          content = firstMsg?.markdownText || firstMsg?.content || '';
        }
        return {
          role: item.entity === 'USER' ? 'user' as const : 'assistant' as const,
          content: content
        };
      })
      .filter(item => item.content.trim().length > 0); // 过滤空内容
    
    let fullResponse = '';
    let toolExecutionStatus: Array<{ toolName: string; status: 'executing' | 'completed' | 'failed' }> = [];
    const streamStartTime = Date.now();
    let chunkCount = 0;
    let totalContentLength = 0;

    console.log('[Sidebar] 【溯源追踪】开始流式聊天请求', {
      traceId,
      userInputLength: userInput.length,
      historyLength: history.length,
      workspaceRoot,
      openFilesCount: openFiles?.length || 0,
      geminiHistoryLength: this.geminiHistory.length,
      systemItemId: systemItem.id,
      systemItemMarkdownText: systemItem.markdownText,
      systemItemMarkdownTextType: typeof systemItem.markdownText
    });

    try {
      console.log('[Sidebar] 【溯源追踪】准备开始 for await 循环', {
        traceId,
        chunkCount,
        fullResponseLength: fullResponse.length,
        fullResponseType: typeof fullResponse,
        systemItemId: systemItem.id,
        systemItemMarkdownText: systemItem.markdownText,
        systemItemMarkdownTextType: typeof systemItem.markdownText
      });
      
      for await (const event of localService.chatStream({
        message: userInput,
        history: history.length > 0 ? history : undefined,
        traceId,
        workspaceRoot,
        openFiles
      }, abortSignal)) {
        if (abortSignal.aborted) {
          console.log('[Sidebar] 【业务修复】收到 abort 信号，退出循环');
          break;
        }

        // 【业务修复】无条件记录每个事件（确保能看到）
        console.log('[Sidebar] 【业务修复】收到事件', {
          eventType: event.type,
          eventDataType: typeof event.data,
          eventDataValue: typeof event.data === 'string' 
            ? event.data.substring(0, 50) 
            : (typeof event.data === 'object' && event.data !== null
                ? JSON.stringify(event.data).substring(0, 200)
                : String(event.data).substring(0, 50)),
          eventDataContainsObjectObject: typeof event.data === 'string' && event.data.includes('[object Object]'),
          chunkCount,
          fullResponseType: typeof fullResponse,
          fullResponseLength: typeof fullResponse === 'string' ? fullResponse.length : 0,
          fullResponseContainsObjectObject: typeof fullResponse === 'string' && fullResponse.includes('[object Object]'),
          fullEvent: event // 记录完整事件对象
        });

        // 处理工具调用完成事件
        if (event.type === 'tool_calls_completed') {
          console.log('[Sidebar] 收到工具调用完成事件', {
            traceId,
            toolCallsCount: event.data.toolCalls.length,
            toolNames: event.data.toolCalls.map((tc: { name: string; id: string }) => tc.name),
            responses: event.data.responses.map((r: { name: string; success: boolean }) => ({ name: r.name, success: r.success }))
          });
          
          // 更新工具执行状态
          event.data.toolCalls.forEach((toolCall: { name: string; id: string }, index: number) => {
            const existingIndex = toolExecutionStatus.findIndex(t => t.toolName === toolCall.name);
            const response = event.data.responses[index];
            const status: 'executing' | 'completed' | 'failed' = response?.success ? 'completed' : 'failed';
            
            if (existingIndex >= 0) {
              toolExecutionStatus[existingIndex].status = status;
            } else {
              toolExecutionStatus.push({ toolName: toolCall.name, status });
            }
          });
          
          // 更新系统消息，添加工具执行状态（但不显示工具调用的 JSON）
          const toolStatusText = this.formatToolExecutionStatus(toolExecutionStatus);
          systemItem.markdownText = fullResponse + (toolStatusText ? '\n\n' + toolStatusText : '');
          await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');
          continue;
        }

        // 处理文本内容
        if (event.type === 'content') {
          // 【根因定位】记录 event.data 的原始类型和值
          const eventDataType = typeof event.data;
          if (eventDataType !== 'string') {
            console.error('[Sidebar] ⚠️【根因定位】event.data 不是字符串！', {
              type: eventDataType,
              value: event.data,
              valuePreview: eventDataType === 'object' && event.data !== null
                ? (Array.isArray(event.data) 
                    ? `[Array(${event.data.length})]` 
                    : JSON.stringify(event.data).substring(0, 200))
                : String(event.data).substring(0, 200),
              eventType: event.type,
              fullEvent: event
            });
          }
          
          // 【业务修复】确保 event.data 是字符串
          let contentData = event.data;
          
          // 【溯源追踪】记录 event.data 的原始值
          if (typeof event.data === 'string' && event.data === '[object Object]') {
            console.error('[Sidebar] ⚠️【溯源追踪】event.data 本身就是 "[object Object]" 字符串！', {
              chunkCount,
              eventType: event.type,
              eventData: event.data,
              eventDataType: typeof event.data,
              fullEvent: event,
              callStack: new Error().stack
            });
          }
          
          if (typeof contentData !== 'string') {
            console.error('[Sidebar] ⚠️【溯源追踪】event.data 不是字符串！', {
              chunkCount,
              eventDataType: typeof event.data,
              eventData: event.data,
              eventDataStringified: typeof event.data === 'object' && event.data !== null
                ? JSON.stringify(event.data)
                : String(event.data),
              fullEvent: event,
              callStack: new Error().stack
            });
            
            // 如果是对象，尝试提取内容或转换为 JSON
            if (typeof contentData === 'object' && contentData !== null) {
              const obj = contentData as any;
              if ('content' in obj && typeof obj.content === 'string') {
                contentData = obj.content;
              } else if ('text' in obj && typeof obj.text === 'string') {
                contentData = obj.text;
              } else if ('message' in obj && typeof obj.message === 'string') {
                contentData = obj.message;
              } else {
                contentData = JSON.stringify(contentData, null, 2);
              }
            } else {
              // 【溯源追踪】如果直接转换为字符串，记录警告
              const stringified = String(contentData);
              if (stringified === '[object Object]') {
                console.error('[Sidebar] ⚠️【溯源追踪】String(contentData) 结果是 "[object Object]"！', {
                  chunkCount,
                  contentData,
                  contentDataType: typeof contentData,
                  stringified,
                  fullEvent: event,
                  callStack: new Error().stack
                });
              }
              contentData = stringified;
            }
          }
          
          // 【业务修复】最终确保 contentData 是字符串类型
          if (typeof contentData !== 'string') {
            const stringified = String(contentData || '');
            if (stringified === '[object Object]') {
              console.error('[Sidebar] ⚠️【溯源追踪】最终转换后 contentData 仍然是 "[object Object]"！', {
                chunkCount,
                contentData,
                contentDataType: typeof contentData,
                stringified,
                fullEvent: event,
                callStack: new Error().stack
              });
            }
            contentData = stringified;
          }
          
          // 【溯源追踪】检查 contentData 是否包含 [object Object]
          if (typeof contentData === 'string' && contentData.includes('[object Object]')) {
            console.error('[Sidebar] ⚠️【溯源追踪】contentData 包含 "[object Object]"！', {
              chunkCount,
              contentData,
              contentDataLength: contentData.length,
              eventData: event.data,
              eventDataType: typeof event.data,
              fullEvent: event,
              callStack: new Error().stack
            });
          }
          
          // 【根因定位】记录 contentData 在赋值前的类型和值（放宽条件，记录前10次）
          if (chunkCount < 10) {
            console.log('[Sidebar] 【根因定位】准备拼接 contentData', {
              chunkCount: chunkCount + 1,
              eventDataType,
              contentDataType: typeof contentData,
              contentDataLength: typeof contentData === 'string' ? contentData.length : 0,
              contentDataPreview: typeof contentData === 'string' ? contentData.substring(0, 50) : String(contentData).substring(0, 50),
              fullResponseType: typeof fullResponse,
              fullResponseLength: typeof fullResponse === 'string' ? fullResponse.length : 0,
              fullResponsePreview: typeof fullResponse === 'string' ? fullResponse.substring(0, 50) : String(fullResponse).substring(0, 50)
            });
          }
          
          // 【根因定位】确保 fullResponse 是字符串（防止之前被错误赋值）
          if (typeof fullResponse !== 'string') {
            console.error('[Sidebar] ⚠️【根因定位】fullResponse 不是字符串！', {
              type: typeof fullResponse,
              value: fullResponse,
              valuePreview: typeof fullResponse === 'object' && fullResponse !== null
                ? JSON.stringify(fullResponse).substring(0, 200)
                : String(fullResponse).substring(0, 200),
              chunkCount
            });
            fullResponse = typeof fullResponse === 'string' ? fullResponse : String(fullResponse || '');
          }
          
          // 【根因定位】确保 contentData 是字符串（双重检查）
          if (typeof contentData !== 'string') {
            console.error('[Sidebar] ⚠️【业务修复】contentData 在拼接前仍然不是字符串！强制转换', {
              type: typeof contentData,
              value: contentData,
              valuePreview: typeof contentData === 'object' && contentData !== null
                ? JSON.stringify(contentData).substring(0, 200)
                : String(contentData).substring(0, 200),
              chunkCount
            });
            
            // 【业务修复】如果是对象，尝试提取内容
            if (typeof contentData === 'object' && contentData !== null) {
              const obj = contentData as any;
              if ('content' in obj && typeof obj.content === 'string') {
                contentData = obj.content;
              } else if ('text' in obj && typeof obj.text === 'string') {
                contentData = obj.text;
              } else if ('message' in obj && typeof obj.message === 'string') {
                contentData = obj.message;
              } else if ('data' in obj && typeof obj.data === 'string') {
                contentData = obj.data;
              } else {
                contentData = JSON.stringify(contentData, null, 2);
              }
            } else {
              contentData = String(contentData || '');
            }
          }
          
          // 【业务修复】最终确保 contentData 是字符串（三重检查）
          if (typeof contentData !== 'string') {
            console.error('[Sidebar] ⚠️【业务修复】contentData 在最终检查时仍然不是字符串！强制转换为空字符串', {
              type: typeof contentData,
              value: contentData,
              chunkCount
            });
            contentData = '';
          }
          
          // 【业务修复】最终确保 contentData 是字符串（在拼接前最后一次检查）
          if (typeof contentData !== 'string') {
            console.error('[Sidebar] ⚠️【业务修复】拼接前 contentData 仍然不是字符串！强制转换', {
              chunkCount,
              contentDataType: typeof contentData,
              contentDataValue: contentData,
              contentDataValuePreview: typeof contentData === 'object' && contentData !== null
                ? JSON.stringify(contentData).substring(0, 200)
                : String(contentData).substring(0, 200),
              eventDataType: typeof event.data,
              eventDataValue: event.data
            });
            
            // 如果是对象，尝试提取内容
            if (typeof contentData === 'object' && contentData !== null) {
              const obj = contentData as any;
              if ('content' in obj && typeof obj.content === 'string') {
                contentData = obj.content;
              } else if ('text' in obj && typeof obj.text === 'string') {
                contentData = obj.text;
              } else if ('message' in obj && typeof obj.message === 'string') {
                contentData = obj.message;
              } else if ('data' in obj && typeof obj.data === 'string') {
                contentData = obj.data;
              } else {
                // 无法提取，使用空字符串而不是 [object Object]
                console.error('[Sidebar] ⚠️【业务修复】无法从对象中提取内容，使用空字符串');
                contentData = '';
              }
            } else {
              contentData = '';
            }
          }
          
          // 【业务修复】检查 contentData 是否包含 [object Object]（说明之前被错误转换）
          if (typeof contentData === 'string' && contentData.includes('[object Object]')) {
            console.error('[Sidebar] ⚠️【业务修复】contentData 包含 [object Object]！清空内容', {
              contentDataLength: contentData.length,
              contentDataPreview: contentData.substring(0, 200),
              chunkCount,
              eventData: event.data,
              eventDataType: typeof event.data
            });
            contentData = '';
          }
          
          chunkCount++;
          totalContentLength += contentData.length;
          
          // 【溯源追踪】检查拼接前的值
          const beforeConcatFullResponse = fullResponse;
          const beforeConcatContentData = contentData;
          
          // 【溯源追踪】如果 contentData 是 [object Object]，记录错误
          if (typeof contentData === 'string' && contentData === '[object Object]') {
            console.error('[Sidebar] ⚠️【溯源追踪】拼接前 contentData 就是 "[object Object]"！', {
              chunkCount,
              beforeConcatFullResponse,
              beforeConcatFullResponseType: typeof beforeConcatFullResponse,
              beforeConcatContentData,
              beforeConcatContentDataType: typeof beforeConcatContentData,
              eventData: event.data,
              eventDataType: typeof event.data,
              fullEvent: event,
              callStack: new Error().stack
            });
          }
          
          fullResponse = fullResponse + contentData; // 使用显式字符串拼接
          
          // 【溯源追踪】检查拼接后的值
          if (typeof fullResponse === 'string' && fullResponse.includes('[object Object]')) {
            console.error('[Sidebar] ⚠️【溯源追踪】拼接后 fullResponse 包含 "[object Object]"！', {
              chunkCount,
              beforeConcatFullResponse,
              beforeConcatContentData,
              afterConcatFullResponse: fullResponse,
              afterConcatFullResponseType: typeof fullResponse,
              eventData: event.data,
              eventDataType: typeof event.data,
              fullEvent: event,
              callStack: new Error().stack
            });
          }
          
          // 【根因定位】记录拼接后的 fullResponse（放宽条件，记录前10次）
          if (chunkCount <= 10) {
            console.log('[Sidebar] 【根因定位】拼接后的 fullResponse', {
              chunkCount,
              fullResponseType: typeof fullResponse,
              fullResponseLength: fullResponse.length,
              fullResponsePreview: fullResponse.substring(0, 100),
              fullResponseContainsObjectObject: typeof fullResponse === 'string' && fullResponse.includes('[object Object]')
            });
          }
          
          // 【根因定位】每次拼接后都检查 fullResponse 类型（无条件）
          if (typeof fullResponse !== 'string') {
            console.error('[Sidebar] ⚠️【根因定位】拼接后 fullResponse 不是字符串！', {
              chunkCount,
              fullResponseType: typeof fullResponse,
              fullResponseValue: fullResponse,
              contentDataType: typeof contentData,
              contentDataValue: contentData
            });
          }
          
          // 【根因定位】赋值前检查 fullResponse 类型
          if (typeof fullResponse !== 'string') {
            console.error('[Sidebar] ⚠️【根因定位】赋值前 fullResponse 不是字符串！', {
              chunkCount,
              fullResponseType: typeof fullResponse,
              fullResponseValue: fullResponse,
              fullResponsePreview: typeof fullResponse === 'object' && fullResponse !== null
                ? JSON.stringify(fullResponse).substring(0, 200)
                : String(fullResponse).substring(0, 200)
            });
            fullResponse = String(fullResponse || '');
          }
          
          // 【业务修复】最终确保 fullResponse 是字符串（在赋值前最后一次检查）
          if (typeof fullResponse !== 'string') {
            console.error('[Sidebar] ⚠️【业务修复】赋值前 fullResponse 仍然不是字符串！强制转换', {
              chunkCount,
              fullResponseType: typeof fullResponse,
              fullResponseValue: fullResponse,
              fullResponseStringified: typeof fullResponse === 'object' && fullResponse !== null
                ? JSON.stringify(fullResponse).substring(0, 200)
                : String(fullResponse).substring(0, 200)
            });
            fullResponse = String(fullResponse || '');
          }
          
          // 【业务修复】检查 fullResponse 是否包含 [object Object]（在赋值前）
          if (typeof fullResponse === 'string' && fullResponse.includes('[object Object]')) {
            console.error('[Sidebar] ⚠️【业务修复】赋值前 fullResponse 包含 [object Object]！', {
              chunkCount,
              fullResponseLength: fullResponse.length,
              fullResponsePreview: fullResponse.substring(0, 200),
              contentDataPreview: typeof contentData === 'string' ? contentData.substring(0, 50) : String(contentData).substring(0, 50),
              contentDataType: typeof contentData,
              eventDataType: typeof event.data,
              eventDataPreview: typeof event.data === 'string' ? event.data.substring(0, 50) : String(event.data).substring(0, 50)
            });
            // 【业务修复】尝试修复：清空包含 [object Object] 的部分
            // 但这样会丢失所有内容，所以先记录错误，不清空
            // fullResponse = fullResponse.replace(/\[object Object\]/g, '');
          }
          
          // 【业务修复】记录赋值前的状态
          const beforeAssignMarkdownText = systemItem.markdownText;
          const beforeAssignFullResponse = fullResponse;
          
          // 【溯源追踪】在赋值前详细记录所有相关信息
          console.log('[Sidebar] 【溯源追踪】准备赋值 systemItem.markdownText', {
            chunkCount,
            systemItemId: systemItem.id,
            beforeAssignMarkdownText,
            beforeAssignMarkdownTextType: typeof beforeAssignMarkdownText,
            beforeAssignFullResponse,
            beforeAssignFullResponseType: typeof beforeAssignFullResponse,
            beforeAssignFullResponseLength: typeof beforeAssignFullResponse === 'string' ? beforeAssignFullResponse.length : 0,
            beforeAssignFullResponsePreview: typeof beforeAssignFullResponse === 'string' 
              ? beforeAssignFullResponse.substring(0, 100) 
              : String(beforeAssignFullResponse).substring(0, 100),
            beforeAssignFullResponseContainsObjectObject: typeof beforeAssignFullResponse === 'string' && beforeAssignFullResponse.includes('[object Object]'),
            contentData,
            contentDataType: typeof contentData,
            contentDataLength: typeof contentData === 'string' ? contentData.length : 0,
            contentDataPreview: typeof contentData === 'string' ? contentData.substring(0, 100) : String(contentData).substring(0, 100),
            contentDataContainsObjectObject: typeof contentData === 'string' && contentData.includes('[object Object]'),
            eventData: event.data,
            eventDataType: typeof event.data,
            eventDataLength: typeof event.data === 'string' ? event.data.length : 0,
            eventDataPreview: typeof event.data === 'string' ? event.data.substring(0, 100) : String(event.data).substring(0, 100),
            eventDataContainsObjectObject: typeof event.data === 'string' && event.data.includes('[object Object]'),
            fullEvent: event
          });
          
          // 【溯源追踪】检查 fullResponse 是否包含 [object Object]
          if (typeof fullResponse === 'string' && fullResponse === '[object Object]') {
            console.error('[Sidebar] ⚠️【溯源追踪】发现 fullResponse 就是 "[object Object]"！', {
              chunkCount,
              fullResponse,
              fullResponseType: typeof fullResponse,
              contentData,
              contentDataType: typeof contentData,
              eventData: event.data,
              eventDataType: typeof event.data,
              eventDataStringified: typeof event.data === 'object' ? JSON.stringify(event.data) : String(event.data),
              eventFull: event,
              callStack: new Error().stack
            });
          }
          
          systemItem.markdownText = fullResponse;
          
          // 【溯源追踪】在赋值后立即记录
          console.log('[Sidebar] 【溯源追踪】赋值后 systemItem.markdownText', {
            chunkCount,
            systemItemId: systemItem.id,
            afterAssignMarkdownText: systemItem.markdownText,
            afterAssignMarkdownTextType: typeof systemItem.markdownText,
            afterAssignMarkdownTextLength: typeof systemItem.markdownText === 'string' ? systemItem.markdownText.length : 0,
            afterAssignMarkdownTextPreview: typeof systemItem.markdownText === 'string' 
              ? systemItem.markdownText.substring(0, 100) 
              : String(systemItem.markdownText).substring(0, 100),
            afterAssignMarkdownTextContainsObjectObject: typeof systemItem.markdownText === 'string' && systemItem.markdownText.includes('[object Object]')
          });
          
          // 【业务修复】记录赋值后的状态，并检查 this.geminiHistory 中的值
          const geminiHistoryItem = this.geminiHistory.find(item => item.id === systemItem.id);
          const geminiHistoryItemMarkdownText = geminiHistoryItem?.markdownText;
          
          console.log('[Sidebar] 【业务修复】赋值 systemItem.markdownText', {
            chunkCount,
            systemItemId: systemItem.id,
            beforeAssignMarkdownText: beforeAssignMarkdownText,
            beforeAssignMarkdownTextType: typeof beforeAssignMarkdownText,
            beforeAssignFullResponse: beforeAssignFullResponse,
            beforeAssignFullResponseType: typeof beforeAssignFullResponse,
            beforeAssignFullResponseContainsObjectObject: typeof beforeAssignFullResponse === 'string' && beforeAssignFullResponse.includes('[object Object]'),
            afterAssignMarkdownText: systemItem.markdownText,
            afterAssignMarkdownTextType: typeof systemItem.markdownText,
            afterAssignMarkdownTextContainsObjectObject: typeof systemItem.markdownText === 'string' && systemItem.markdownText.includes('[object Object]'),
            geminiHistoryItemMarkdownText: geminiHistoryItemMarkdownText,
            geminiHistoryItemMarkdownTextType: typeof geminiHistoryItemMarkdownText,
            areEqual: systemItem.markdownText === geminiHistoryItemMarkdownText,
            fullResponseLength: typeof fullResponse === 'string' ? fullResponse.length : 0,
            fullResponseContainsObjectObject: typeof fullResponse === 'string' && fullResponse.includes('[object Object]'),
            // 【溯源追踪】记录数据来源
            contentData,
            contentDataType: typeof contentData,
            contentDataContainsObjectObject: typeof contentData === 'string' && contentData.includes('[object Object]'),
            eventData: event.data,
            eventDataType: typeof event.data,
            eventDataContainsObjectObject: typeof event.data === 'string' && event.data.includes('[object Object]')
          });
          
          // 【业务修复】赋值后立即检查 systemItem.markdownText 类型和内容
          if (typeof systemItem.markdownText !== 'string') {
            console.error('[Sidebar] ⚠️【业务修复】赋值后 systemItem.markdownText 不是字符串！', {
              chunkCount,
              markdownTextType: typeof systemItem.markdownText,
              markdownTextValue: systemItem.markdownText,
              markdownTextPreview: typeof systemItem.markdownText === 'object' && systemItem.markdownText !== null
                ? JSON.stringify(systemItem.markdownText).substring(0, 200)
                : String(systemItem.markdownText).substring(0, 200),
              fullResponseType: typeof fullResponse,
              systemItemId: systemItem.id
            });
            systemItem.markdownText = String(systemItem.markdownText || '');
          } else {
            // 【业务修复】检查 markdownText 的内容是否包含 [object Object]
            if (systemItem.markdownText.includes('[object Object]')) {
              console.error('[Sidebar] ⚠️【业务修复】markdownText 包含 [object Object]！', {
                chunkCount,
                markdownTextLength: systemItem.markdownText.length,
                markdownTextPreview: systemItem.markdownText.substring(0, 200),
                fullResponsePreview: typeof fullResponse === 'string' ? fullResponse.substring(0, 200) : String(fullResponse).substring(0, 200),
                contentDataPreview: typeof contentData === 'string' ? contentData.substring(0, 50) : String(contentData).substring(0, 50),
                contentDataType: typeof contentData,
                eventDataPreview: typeof event.data === 'string' ? event.data.substring(0, 50) : String(event.data).substring(0, 50),
                eventDataType: typeof event.data,
                // 【业务修复】检查 this.geminiHistory 中的值
                geminiHistoryItemMarkdownText: geminiHistoryItemMarkdownText,
                geminiHistoryItemMarkdownTextType: typeof geminiHistoryItemMarkdownText,
                geminiHistoryItemMarkdownTextContainsObjectObject: typeof geminiHistoryItemMarkdownText === 'string' && geminiHistoryItemMarkdownText.includes('[object Object]')
              });
            } else if (chunkCount <= 10) {
              // 放宽条件：记录前10次
              console.log('[Sidebar] 【业务修复】赋值后 systemItem.markdownText 检查通过', {
                chunkCount,
                markdownTextType: typeof systemItem.markdownText,
                markdownTextLength: systemItem.markdownText.length,
                markdownTextPreview: systemItem.markdownText.substring(0, 100)
              });
            }
          }
          
          // 在流式输出过程中也尝试提取 workspaceChange
          const workspaceChange = extractWorkspaceChange(fullResponse, workspaceRoot);
          if (workspaceChange) {
            (systemItem as any).workspaceChange = workspaceChange;
            if (!(systemItem as any).ideContext) {
              (systemItem as any).ideContext = {
                currentFile: { path: '' },
                otherFiles: [],
                snippets: []
              };
            }
          }
          
          // 【业务修复】检查 fullResponse 是否包含 [object Object]（在设置 agentMessages 前）
          if (typeof fullResponse === 'string' && fullResponse.includes('[object Object]')) {
            console.error('[Sidebar] ⚠️【业务修复】设置 agentMessages 前 fullResponse 包含 [object Object]！', {
              chunkCount,
              fullResponseLength: fullResponse.length,
              fullResponsePreview: fullResponse.substring(0, 200),
              contentDataPreview: typeof contentData === 'string' ? contentData.substring(0, 50) : String(contentData).substring(0, 50),
              contentDataType: typeof contentData,
              eventDataPreview: typeof event.data === 'string' ? event.data.substring(0, 50) : String(event.data).substring(0, 50),
              eventDataType: typeof event.data
            });
          }
          
          systemItem.agentMessages = [
            {
              id: traceId,
              markdownText: fullResponse,
              traceId
            }
          ];
          
          // 【业务修复】记录 agentMessages 设置后的状态
          console.log('[Sidebar] 【业务修复】设置 agentMessages', {
            chunkCount,
            systemItemId: systemItem.id,
            agentMessagesMarkdownText: (systemItem.agentMessages[0] as any)?.markdownText,
            agentMessagesMarkdownTextType: typeof (systemItem.agentMessages[0] as any)?.markdownText,
            agentMessagesMarkdownTextLength: typeof (systemItem.agentMessages[0] as any)?.markdownText === 'string' 
              ? (systemItem.agentMessages[0] as any).markdownText.length 
              : 0,
            agentMessagesMarkdownTextPreview: typeof (systemItem.agentMessages[0] as any)?.markdownText === 'string'
              ? (systemItem.agentMessages[0] as any).markdownText.substring(0, 100)
              : String((systemItem.agentMessages[0] as any)?.markdownText || '').substring(0, 100),
            // 【业务修复】检查 this.geminiHistory 中的值
            geminiHistoryItemMarkdownText: this.geminiHistory.find(item => item.id === systemItem.id)?.markdownText,
            geminiHistoryItemMarkdownTextType: typeof this.geminiHistory.find(item => item.id === systemItem.id)?.markdownText,
            geminiHistoryItemMarkdownTextPreview: typeof this.geminiHistory.find(item => item.id === systemItem.id)?.markdownText === 'string'
              ? this.geminiHistory.find(item => item.id === systemItem.id)!.markdownText.substring(0, 100)
              : String(this.geminiHistory.find(item => item.id === systemItem.id)?.markdownText || '').substring(0, 100)
          });
          
          await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');
        }
      }

      // 流式输出结束
      const streamDuration = Date.now() - streamStartTime;
      if (!abortSignal.aborted && fullResponse) {
        // 调试日志：检查最终响应内容
        console.log('[Sidebar] 流式输出完成', {
          traceId,
          fullResponseLength: fullResponse.length,
          chunkCount,
          totalContentLength,
          duration: streamDuration,
          responsePreview: fullResponse.substring(0, 200) || '空',
          hasWorkspaceChange: !!(systemItem as any).workspaceChange
        });
        systemItem.markdownText = fullResponse;
        
        const workspaceChange = extractWorkspaceChange(fullResponse, workspaceRoot);
        if (workspaceChange) {
          (systemItem as any).workspaceChange = workspaceChange;
          if (!(systemItem as any).ideContext) {
            (systemItem as any).ideContext = {
              currentFile: { path: '' },
              otherFiles: [],
              snippets: []
            };
          }
        }
        
        (systemItem as any).status = {
          state: 'completed',
          timestamp: new Date().toISOString()
        };
        
        await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY_ENDED');
        await new Promise(resolve => setTimeout(resolve, 50));
        await webview.postMessage({
          type: 'GET_CHAT_HISTORY_COMPLETE',
          history: this.geminiHistory,
          errorMessage: undefined,
          errorMessageIsWarning: false,
          errorActions: []
        });
      } else if (abortSignal.aborted) {
        (systemItem as any).isCancelledRequest = true;
        systemItem.markdownText = fullResponse || '';
        await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY_ENDED');
        await new Promise(resolve => setTimeout(resolve, 50));
        await webview.postMessage({
          type: 'GET_CHAT_HISTORY_COMPLETE',
          history: this.geminiHistory,
          errorMessage: undefined,
          errorMessageIsWarning: false,
          errorActions: []
        });
      }
    } catch (error: any) {
      if (abortSignal.aborted) {
        (systemItem as any).isCancelledRequest = true;
        systemItem.markdownText = fullResponse || '';
        await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY_ENDED');
        await webview.postMessage({
          type: 'GET_CHAT_HISTORY_COMPLETE',
          history: this.geminiHistory
        });
      } else {
        const errorMessage = error?.message ?? '对话失败，请稍后重试。';
        (systemItem as any).agentRequestError = errorMessage;
        await webview.postMessage({
          type: 'SUBMIT_CHAT_INPUT_FAILED',
          errorMessage
        });
        await this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY_ENDED', errorMessage);
        await new Promise(resolve => setTimeout(resolve, 50));
        await webview.postMessage({
          type: 'GET_CHAT_HISTORY_COMPLETE',
          history: this.geminiHistory,
          errorMessage,
          errorMessageIsWarning: false,
          errorActions: []
        });
      }
    } finally {
      if (this.currentChatAbortController?.signal === abortSignal) {
        this.currentChatAbortController = null;
        this.currentChatSectionId = null;
      }
    }
  }

  private async handleCancelChatRequest(): Promise<void> {
    if (this.currentChatAbortController) {
      this.currentChatAbortController.abort();
      this.currentChatAbortController = null;
    }
  }

  private async handleGenerateProjectSnapshotRequest(): Promise<void> {
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
      const webview = this.getWebview();
      if (webview) {
        await webview.postMessage({
          type: 'PROJECT_SNAPSHOT_ERROR',
          errorMessage: '当前没有打开的工作区，无法生成项目快照。'
        });
      }
      return;
    }

    try {
      const response = await localService.generateProjectSnapshot({ save: true, workspaceRoot });
      this.sendProjectSnapshot(response.snapshot);
    } catch (error: any) {
      this.sendProjectSnapshotError(error.message || '未知错误');
    }
  }

  private handleSectionSelected(message: GeminiSectionSelectedMessage): void {
    // 处理区域选择
  }

  private async handleApplyWorkspaceChange(message: GeminiApplyWorkspaceChangeMessage): Promise<void> {
    const webview = this.getWebview();
    if (!webview) return;

    const files = message.files ?? [];
    if (files.length === 0) {
      return;
    }

    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
      vscode.window.showErrorMessage('无法应用更改：未找到工作区。');
      return;
    }

    // 使用统一的前置任务验证
    const { validateBeforeSave, formatValidationMessage } = await import('../utils/preSaveValidator');
    
    // 执行完整的前置任务验证
    const validationResult = await validateBeforeSave(
      files.map(f => ({ filePath: f.filePath, newText: f.newText })),
      workspaceRoot
    );
    
    // 如果有错误，直接返回
    if (!validationResult.valid) {
      const errorMsg = formatValidationMessage(validationResult);
      vscode.window.showErrorMessage(errorMsg);
      this.postActionLog(`前置验证失败：\n${errorMsg}`, 'error');
      await webview.postMessage({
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

    // 移除确认对话框，直接保存
    // 如果需要确认，可以在这里添加配置选项

    // 构建变更列表
    const changes = validationResult.fileInfos.map((fileInfo) => {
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

      if (response.conflicts && response.conflicts.length > 0) {
        const errorMsg = `保存失败，存在冲突：\n${response.conflicts.join('\n')}`;
        vscode.window.showErrorMessage(errorMsg);
        this.postActionLog(errorMsg, 'error');
        await webview.postMessage({
          type: 'WORKSPACE_CHANGE_APPLIED',
          success: false,
          chatSectionId: message.chatSectionId,
          errorMessage: errorMsg
        });
        return;
      }

      if (response.applied.length === 0) {
        const errorMsg = '所有文件操作都失败了。请检查后端日志。';
        vscode.window.showErrorMessage(errorMsg);
        this.postActionLog(errorMsg, 'error');
        await webview.postMessage({
          type: 'WORKSPACE_CHANGE_APPLIED',
          success: false,
          chatSectionId: message.chatSectionId,
          errorMessage: errorMsg
        });
        return;
      }
      
      // 验证文件是否真的被创建/更新
      const { resolveFilePath } = await import('../utils/pathUtils');
      const { diagnoseFileOperation, formatDiagnosticResult } = await import('../utils/fileDiagnostics');
      
      const savedFiles: string[] = [];
      const failedFiles: string[] = [];
      
      for (const appliedFile of response.applied) {
        const fileInfo = fileList.find(f => f.relativePath === appliedFile.path);
        if (fileInfo) {
          const resolvedPath = appliedFile.fullPath || resolveFilePath(appliedFile.path, workspaceRoot);
          
          // 等待文件系统操作完成
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          let exists = fs.existsSync(resolvedPath);
          let fileStats: fs.Stats | null = null;
          
          if (exists) {
            try {
              fileStats = fs.statSync(resolvedPath);
              exists = fileStats.isFile();
            } catch {
              exists = false;
            }
          }
          
          if (exists && fileStats) {
            savedFiles.push(`${appliedFile.path} (${resolvedPath}, ${fileStats.size} bytes)`);
          } else {
            // 文件不存在，执行自动诊断
            const diagnosticResult = await diagnoseFileOperation(
              appliedFile.path,
              workspaceRoot,
              response
            );
            const diagnosticMessage = formatDiagnosticResult(diagnosticResult);
            this.postActionLog(diagnosticMessage, 'error');
            failedFiles.push(`${appliedFile.path} (文件未找到)`);
          }
        } else {
          failedFiles.push(`${appliedFile.path} (无法找到文件信息)`);
        }
      }

      // 显示结果
      if (savedFiles.length > 0) {
        const fileListMsg = savedFiles.length <= 3 
          ? savedFiles.join('\n')
          : `${savedFiles.slice(0, 3).join('\n')}\n... 还有 ${savedFiles.length - 3} 个文件`;
        
        const successMsg = `✅ 已成功保存 ${savedFiles.length} 个文件：\n${fileListMsg}`;
        vscode.window.showInformationMessage(successMsg);
        this.postActionLog(`已成功保存 ${savedFiles.length} 个文件：\n${savedFiles.join('\n')}`, 'info');
        
        // 刷新已打开的文件
        for (const appliedFile of response.applied) {
          const fileInfo = fileList.find(f => f.relativePath === appliedFile.path);
          if (fileInfo) {
            const resolvedPath = appliedFile.fullPath || resolveFilePath(appliedFile.path, workspaceRoot);
            try {
              const uri = vscode.Uri.file(resolvedPath);
              
              // 查找已打开的文档
              const openDocument = vscode.workspace.textDocuments.find(doc => 
                doc.uri.fsPath === resolvedPath || doc.uri.fsPath.toLowerCase() === resolvedPath.toLowerCase()
              );
              
              if (openDocument) {
                // 重新打开文档以刷新内容
                // VS Code 会自动检测文件变化并提示用户重新加载
                try {
                  // 先关闭文档（如果它已打开）
                  const editor = vscode.window.visibleTextEditors.find(e => 
                    e.document.uri.fsPath === resolvedPath || 
                    e.document.uri.fsPath.toLowerCase() === resolvedPath.toLowerCase()
                  );
                  
                  if (editor && !editor.document.isDirty) {
                    // 如果文档没有未保存的更改，直接重新打开即可刷新
                    const document = await vscode.workspace.openTextDocument(uri);
                    await vscode.window.showTextDocument(document, { 
                      preview: false,
                      preserveFocus: true // 保持当前焦点，不切换编辑器
                    });
                  } else if (editor && editor.document.isDirty) {
                    // 如果文档有未保存的更改，提示用户
                    // VS Code 会在文件外部更改时自动提示用户重新加载
                    // 我们只需要确保文档已打开，VS Code 会自动处理
                    this.postActionLog(`文件 ${appliedFile.path} 有未保存的更改，请手动重新加载`, 'info');
                  }
                } catch (reloadError: any) {
                  this.postActionLog(`刷新文件失败：${appliedFile.path}, ${reloadError.message}`, 'error');
                }
              }
            } catch (reloadError: any) {
              this.postActionLog(`刷新文件失败：${appliedFile.path}, ${reloadError.message}`, 'error');
            }
          }
        }
        
        vscode.commands.executeCommand('workbench.files.action.refreshFilesExplorer');
      }
      
      if (failedFiles.length > 0) {
        vscode.window.showWarningMessage(`⚠️ ${failedFiles.length} 个文件保存失败：\n${failedFiles.join('\n')}`);
        this.postActionLog(`保存失败的文件：\n${failedFiles.join('\n')}`, 'error');
      }

      this.markWorkspaceChangeAsApplied(message.chatSectionId, files);

      await webview.postMessage({
        type: 'WORKSPACE_CHANGE_APPLIED',
        success: true,
        chatSectionId: message.chatSectionId,
        files: files.map((file) => file.filePath)
      });
    } catch (error: any) {
      const errorMessage = error?.message ?? '应用更改失败';
      vscode.window.showErrorMessage(errorMessage);
      this.postActionLog(`应用更改失败: ${errorMessage}`, 'error');
      await webview.postMessage({
        type: 'WORKSPACE_CHANGE_APPLIED',
        success: false,
        chatSectionId: message.chatSectionId,
        errorMessage
      });
    }
  }

  private async handleRejectWorkspaceChange(message: GeminiApplyWorkspaceChangeMessage): Promise<void> {
    const webview = this.getWebview();
    if (!webview) return;

    const files = message.files || [];
    this.markWorkspaceChangeAsRejected(message.chatSectionId, files);
    this.postActionLog(`已拒绝 ${files.length} 个文件的更改`, 'info');
    await webview.postMessage({
      type: 'WORKSPACE_CHANGE_REJECTED',
      success: false,
      chatSectionId: message.chatSectionId,
      files: files.map((file) => file.filePath),
      errorMessage: '已拒绝变更'
    });
  }

  private async handleOpenFileInEditor(message: GeminiOpenFileMessage): Promise<void> {
    const filePath = message.filePath?.replace(/^[\\/]+/, '');
    if (!filePath) {
      return;
    }

    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
      vscode.window.showWarningMessage('当前没有打开的工作区。');
      return;
    }
    
    // 确保打开文件时不影响侧边栏视图
    // 侧边栏视图在独立的视图容器中，与代码编辑区完全隔离

    const fullPath = resolveFilePath(filePath, workspaceRoot);
    const isNewFile = (message as any).isNewFile === true;
    
    try {
      if (isNewFile) {
        // 新增文件：创建临时文件用于预览
        const tempDir = path.join(workspaceRoot, '.aicoding', 'preview');
        
        // 确保临时目录存在
        if (!fs.existsSync(tempDir)) {
          fs.mkdirSync(tempDir, { recursive: true });
        }
        
        // 使用时间戳确保文件名唯一，避免冲突
        const timestamp = Date.now();
        const baseName = path.basename(filePath);
        const tempFilePath = path.join(tempDir, `${timestamp}_${baseName}`);
        const diffText = (message as any).diffText;
        
        // 如果有diff内容，提取文件内容
        let fileContent = '';
        if (diffText) {
          fileContent = extractFileContentFromDiff(diffText);
        }
        
        // 写入临时文件
        fs.writeFileSync(tempFilePath, fileContent, 'utf-8');
        
        const uri = vscode.Uri.file(tempFilePath);
        
        // 新增文件使用预览模式打开
        // 使用 showTextDocument 而不是 executeCommand，确保文件在编辑器区域打开
        try {
          const document = await vscode.workspace.openTextDocument(uri);
          await vscode.window.showTextDocument(document, {
            preserveFocus: false, // 切换焦点到新打开的编辑器
            preview: true, // 预览模式，允许在同一个标签页中打开多个预览
            viewColumn: vscode.ViewColumn.Active // 在当前活动列打开
          });
        } catch (openError: any) {
          // 如果打开失败，尝试使用命令方式
          await vscode.commands.executeCommand('vscode.open', uri);
        }
      } else {
        // 修改文件：使用 diff editor 显示差异
        const uri = vscode.Uri.file(fullPath);
        // 检查文件是否存在
        if (!fs.existsSync(fullPath)) {
          vscode.window.showWarningMessage(`文件 ${filePath} 不存在`);
          return;
        }
        
        // 读取原始文件内容
        const originalContent = fs.readFileSync(fullPath, 'utf-8');
        
        // 获取 diff 文本（从消息中传递）
        const diffText = (message as any).diffText;
        let modifiedContent = originalContent;
        
        if (diffText) {
          // 从 diff 中提取修改后的内容
          modifiedContent = extractFileContentFromDiff(diffText);
        }
        
        // 创建临时文件用于显示修改后的内容
        const tempDir = path.join(workspaceRoot, '.aicoding', 'preview');
        if (!fs.existsSync(tempDir)) {
          fs.mkdirSync(tempDir, { recursive: true });
        }
        
        const tempFilePath = path.join(tempDir, `modified_${Date.now()}_${path.basename(filePath)}`);
        // 确保使用相同的换行符格式
        fs.writeFileSync(tempFilePath, modifiedContent, { encoding: 'utf-8' });
        
        const originalUri = uri;
        const modifiedUri = vscode.Uri.file(tempFilePath);
        
        // 使用 diff editor 显示差异（VS Code 会自动显示 +/- 和颜色）
        await vscode.commands.executeCommand('vscode.diff', originalUri, modifiedUri, 
          `${path.basename(filePath)} (原始 ↔ 修改)`, {
            preserveFocus: false
          });
      }
    } catch (error: any) {
      const errorMsg = `无法打开文件 ${filePath}: ${error.message}`;
      vscode.window.showErrorMessage(errorMsg);
      console.error('[Sidebar]', errorMsg, error);
    }
  }

  private sendMockHistorySample(): void {
    // TODO: 实现 mock 历史记录
  }

  private postActionLog(message: string, type: 'info' | 'error' | 'warning' = 'info'): void {
    console.log(`[Sidebar] ${message}`);
  }

  private async emitGeminiHistoryUpdate(
    type: 'STREAM_CHAT_HISTORY' | 'STREAM_CHAT_HISTORY_ENDED',
    errorMessage?: string
  ): Promise<void> {
    const webview = this.getWebview();
    if (!webview) return;

    // 【溯源追踪】在开始处理前记录 this.geminiHistory 的原始状态
    console.log(`[Sidebar] 【溯源追踪】emitGeminiHistoryUpdate 开始处理`, {
      type,
      geminiHistoryLength: this.geminiHistory.length,
      geminiHistoryItems: this.geminiHistory.map((item, idx) => ({
        index: idx,
        id: item.id,
        entity: item.entity,
        markdownTextType: typeof item.markdownText,
        markdownTextLength: typeof item.markdownText === 'string' ? item.markdownText.length : 0,
        markdownTextPreview: typeof item.markdownText === 'string' 
          ? item.markdownText.substring(0, 100) 
          : String(item.markdownText).substring(0, 100),
        markdownTextContainsObjectObject: typeof item.markdownText === 'string' && item.markdownText.includes('[object Object]')
      }))
    });
    
    // 确保所有历史记录项的 markdownText 都是字符串
    const sanitizedHistory = this.geminiHistory.map((item, index) => {
      const sanitized = { ...item };
      
      // 【根因定位】检查原始数据 - 在 this.geminiHistory 中的原始值
      const originalMarkdownText = this.geminiHistory[index].markdownText;
      const originalMarkdownTextType = typeof originalMarkdownText;
      
      // 【溯源追踪】如果原始 markdownText 是 [object Object] 字符串，立即记录
      if (typeof originalMarkdownText === 'string' && originalMarkdownText === '[object Object]') {
        console.error(`[Sidebar] ⚠️【溯源追踪】this.geminiHistory[${index}].markdownText 已经是 "[object Object]" 字符串！`, {
          index,
          itemId: item.id,
          entity: item.entity,
          originalMarkdownText,
          originalMarkdownTextType,
          fullItem: this.geminiHistory[index],
          callStack: new Error().stack
        });
      }
      
      // 【业务修复】详细记录原始数据（特别是 SYSTEM 消息）
      if (sanitized.entity === 'SYSTEM') {
        const originalItem = this.geminiHistory[index];
        const agentMessages = (originalItem as any)?.agentMessages;
        const firstAgentMessage = Array.isArray(agentMessages) && agentMessages.length > 0 ? agentMessages[0] : null;
        
        console.log(`[Sidebar] 【业务修复】emitGeminiHistoryUpdate: 检查原始数据 ${index}`, {
          index,
          itemId: sanitized.id,
          originalMarkdownTextType: originalMarkdownTextType,
          originalMarkdownTextValue: originalMarkdownText,
          originalMarkdownTextLength: typeof originalMarkdownText === 'string' ? originalMarkdownText.length : 0,
          originalMarkdownTextPreview: typeof originalMarkdownText === 'string' 
            ? originalMarkdownText.substring(0, 200) 
            : (typeof originalMarkdownText === 'object' && originalMarkdownText !== null
                ? JSON.stringify(originalMarkdownText).substring(0, 200)
                : String(originalMarkdownText).substring(0, 200)),
          originalMarkdownTextContainsObjectObject: typeof originalMarkdownText === 'string' && originalMarkdownText.includes('[object Object]'),
          // 【业务修复】检查 agentMessages
          hasAgentMessages: !!agentMessages,
          agentMessagesLength: Array.isArray(agentMessages) ? agentMessages.length : 0,
          firstAgentMessageMarkdownText: firstAgentMessage?.markdownText,
          firstAgentMessageMarkdownTextType: typeof firstAgentMessage?.markdownText,
          firstAgentMessageMarkdownTextPreview: typeof firstAgentMessage?.markdownText === 'string'
            ? firstAgentMessage.markdownText.substring(0, 100)
            : String(firstAgentMessage?.markdownText || '').substring(0, 100),
          firstAgentMessageMarkdownTextContainsObjectObject: typeof firstAgentMessage?.markdownText === 'string' && firstAgentMessage.markdownText.includes('[object Object]'),
          sanitizedMarkdownTextType: typeof sanitized.markdownText,
          sanitizedMarkdownTextValue: sanitized.markdownText,
          sanitizedMarkdownTextLength: typeof sanitized.markdownText === 'string' ? sanitized.markdownText.length : 0,
          sanitizedMarkdownTextPreview: typeof sanitized.markdownText === 'string' 
            ? sanitized.markdownText.substring(0, 200) 
            : (typeof sanitized.markdownText === 'object' && sanitized.markdownText !== null
                ? JSON.stringify(sanitized.markdownText).substring(0, 200)
                : String(sanitized.markdownText).substring(0, 200)),
          sanitizedMarkdownTextContainsObjectObject: typeof sanitized.markdownText === 'string' && sanitized.markdownText.includes('[object Object]')
        });
      }
      
      if (originalMarkdownText && originalMarkdownTextType !== 'string') {
        console.error(`[Sidebar] ⚠️【根因定位】this.geminiHistory[${index}].markdownText 在原始数据中就是对象！`, {
          index,
          itemId: this.geminiHistory[index].id,
          entity: this.geminiHistory[index].entity,
          markdownTextType: originalMarkdownTextType,
          markdownTextValue: originalMarkdownText,
          markdownTextKeys: originalMarkdownTextType === 'object' && originalMarkdownText !== null 
            ? Object.keys(originalMarkdownText) 
            : null,
          markdownTextStringified: originalMarkdownTextType === 'object' && originalMarkdownText !== null
            ? JSON.stringify(originalMarkdownText).substring(0, 300)
            : String(originalMarkdownText).substring(0, 300),
          hasAgentMessages: !!(this.geminiHistory[index] as any).agentMessages,
          hasWorkspaceChange: !!(this.geminiHistory[index] as any).workspaceChange,
          agentMessagesType: typeof (this.geminiHistory[index] as any).agentMessages,
          agentMessagesValue: (this.geminiHistory[index] as any).agentMessages,
          fullItem: this.geminiHistory[index]
        });
      }
      
      // 【根因定位】检查 sanitized 后的数据
      if (sanitized.markdownText && typeof sanitized.markdownText !== 'string') {
        console.error(`[Sidebar] ⚠️【根因定位】emitGeminiHistoryUpdate: 历史记录项 ${index} 的 markdownText 不是字符串!`, {
          index,
          itemId: sanitized.id,
          entity: sanitized.entity,
          markdownTextType: typeof sanitized.markdownText,
          markdownTextValue: sanitized.markdownText,
          markdownTextKeys: typeof sanitized.markdownText === 'object' && sanitized.markdownText !== null 
            ? Object.keys(sanitized.markdownText) 
            : null,
          markdownTextStringified: typeof sanitized.markdownText === 'object' && sanitized.markdownText !== null
            ? JSON.stringify(sanitized.markdownText).substring(0, 300)
            : String(sanitized.markdownText).substring(0, 300),
          fullItem: sanitized
        });
      }
      
      // 确保 markdownText 是字符串
      if (sanitized.markdownText && typeof sanitized.markdownText !== 'string') {
        console.warn('[Sidebar] 【根因定位】发现非字符串 markdownText，开始清理', {
          index,
          itemId: sanitized.id,
          entity: sanitized.entity,
          markdownTextType: typeof sanitized.markdownText,
          markdownTextValue: sanitized.markdownText
        });
        if (typeof sanitized.markdownText === 'object' && sanitized.markdownText !== null) {
          // 如果是对象，尝试提取可能的文本字段
          const obj = sanitized.markdownText as any;
          if ('content' in obj && typeof obj.content === 'string') {
            sanitized.markdownText = obj.content;
            console.log('[Sidebar] 【根因定位】从对象中提取 content 字段', {
              index,
              extractedLength: obj.content.length,
              extractedPreview: obj.content.substring(0, 100)
            });
          } else if ('text' in obj && typeof obj.text === 'string') {
            sanitized.markdownText = obj.text;
            console.log('[Sidebar] 【根因定位】从对象中提取 text 字段', {
              index,
              extractedLength: obj.text.length,
              extractedPreview: obj.text.substring(0, 100)
            });
          } else if ('message' in obj && typeof obj.message === 'string') {
            sanitized.markdownText = obj.message;
            console.log('[Sidebar] 【根因定位】从对象中提取 message 字段', {
              index,
              extractedLength: obj.message.length,
              extractedPreview: obj.message.substring(0, 100)
            });
          } else {
            sanitized.markdownText = JSON.stringify(sanitized.markdownText, null, 2);
            console.log('[Sidebar] 【根因定位】对象无法提取文本字段，转换为 JSON', {
              index,
              jsonLength: sanitized.markdownText.length,
              jsonPreview: sanitized.markdownText.substring(0, 100)
            });
          }
        } else {
          sanitized.markdownText = String(sanitized.markdownText);
          console.log('[Sidebar] 【根因定位】非对象类型，直接转换为字符串', {
            index,
            convertedLength: sanitized.markdownText.length,
            convertedPreview: sanitized.markdownText.substring(0, 100)
          });
        }
      } else if (!sanitized.markdownText) {
        sanitized.markdownText = '';
      }
      
      // 【业务修复】检查字符串是否包含 [object Object]（说明原始数据是对象但被错误转换为字符串）
      if (typeof sanitized.markdownText === 'string' && sanitized.markdownText.includes('[object Object]')) {
        console.error(`[Sidebar] ⚠️【业务修复】emitGeminiHistoryUpdate: 历史记录项 ${index} 的 markdownText 包含 [object Object]！`, {
          index,
          itemId: sanitized.id,
          entity: sanitized.entity,
          markdownTextType: typeof sanitized.markdownText,
          markdownTextLength: sanitized.markdownText.length,
          markdownTextPreview: sanitized.markdownText.substring(0, 200),
          originalType: originalMarkdownTextType,
          originalValue: originalMarkdownText,
          // 【业务修复】尝试从原始 this.geminiHistory 中恢复
          originalInGeminiHistory: this.geminiHistory[index]?.markdownText,
          originalInGeminiHistoryType: typeof this.geminiHistory[index]?.markdownText,
          // 【业务修复】如果原始值是对象，尝试提取
          canRecoverFromOriginal: originalMarkdownTextType === 'object' && originalMarkdownText !== null
        });
        
        // 【业务修复】尝试从原始对象中恢复（如果原始值是对象）
        if (originalMarkdownTextType === 'object' && originalMarkdownText !== null) {
          const obj = originalMarkdownText as any;
          if ('content' in obj && typeof obj.content === 'string') {
            sanitized.markdownText = obj.content;
            console.log(`[Sidebar] 【业务修复】从原始对象中恢复 content 字段`, {
              index,
              recoveredLength: obj.content.length,
              recoveredPreview: obj.content.substring(0, 100)
            });
          } else if ('text' in obj && typeof obj.text === 'string') {
            sanitized.markdownText = obj.text;
            console.log(`[Sidebar] 【业务修复】从原始对象中恢复 text 字段`, {
              index,
              recoveredLength: obj.text.length,
              recoveredPreview: obj.text.substring(0, 100)
            });
          } else if ('message' in obj && typeof obj.message === 'string') {
            sanitized.markdownText = obj.message;
            console.log(`[Sidebar] 【业务修复】从原始对象中恢复 message 字段`, {
              index,
              recoveredLength: obj.message.length,
              recoveredPreview: obj.message.substring(0, 100)
            });
          } else {
            // 无法恢复，清空内容
            console.error(`[Sidebar] ⚠️【业务修复】无法从原始对象中恢复，清空 markdownText`);
            sanitized.markdownText = '';
          }
        } else {
          // 原始值不是对象，说明问题在更早的阶段，清空内容
          console.error(`[Sidebar] ⚠️【业务修复】原始值不是对象，无法恢复，清空 markdownText`);
          sanitized.markdownText = '';
        }
      }
      
      // 【根因定位】确保 markdownText 最终是字符串类型
      if (typeof sanitized.markdownText !== 'string') {
        console.error(`[Sidebar] ⚠️【根因定位】清理后 markdownText 仍然不是字符串!`, {
          index,
          itemId: sanitized.id,
          markdownTextType: typeof sanitized.markdownText,
          markdownTextValue: sanitized.markdownText,
          markdownTextStringified: typeof sanitized.markdownText === 'object' && sanitized.markdownText !== null
            ? JSON.stringify(sanitized.markdownText).substring(0, 300)
            : String(sanitized.markdownText).substring(0, 300)
        });
        sanitized.markdownText = String(sanitized.markdownText || '');
      }
      
      // 【业务修复】记录清理后的结果（无条件记录所有 SYSTEM 消息）
      if (sanitized.entity === 'SYSTEM') {
        const containsObjectObject = typeof sanitized.markdownText === 'string' && sanitized.markdownText.includes('[object Object]');
        if (containsObjectObject) {
          console.error(`[Sidebar] ⚠️【业务修复】清理后的历史记录项 ${index} 包含 [object Object]！`, {
            index,
            itemId: sanitized.id,
            entity: sanitized.entity,
            markdownTextType: typeof sanitized.markdownText,
            markdownTextLength: sanitized.markdownText.length,
            markdownTextPreview: sanitized.markdownText.substring(0, 200),
            markdownTextFull: sanitized.markdownText, // 记录完整内容
            originalType: originalMarkdownTextType,
            wasCleaned: originalMarkdownTextType !== 'string',
            originalValue: originalMarkdownText,
            originalValueStringified: originalMarkdownTextType === 'object' && originalMarkdownText !== null
              ? JSON.stringify(originalMarkdownText).substring(0, 300)
              : String(originalMarkdownText).substring(0, 300)
          });
        } else {
          console.log(`[Sidebar] 【业务修复】清理后的历史记录项 ${index}`, {
            index,
            itemId: sanitized.id,
            entity: sanitized.entity,
            markdownTextType: typeof sanitized.markdownText,
            markdownTextLength: sanitized.markdownText.length,
            markdownTextPreview: sanitized.markdownText.substring(0, 200),
            originalType: originalMarkdownTextType,
            wasCleaned: originalMarkdownTextType !== 'string'
          });
        }
      }
      
      return sanitized;
    });

    // 【根因定位】调试日志：检查发送给前端的消息
    const lastSystemItem = sanitizedHistory.find(item => item.entity === 'SYSTEM');
    if (lastSystemItem) {
      console.log(`[Sidebar] 【根因定位】emitGeminiHistoryUpdate: ${type}`);
      console.log(`[Sidebar] 【根因定位】最后一条 SYSTEM 消息 markdownText 类型:`, typeof lastSystemItem.markdownText);
      if (typeof lastSystemItem.markdownText === 'string') {
        console.log(`[Sidebar] 【根因定位】最后一条 SYSTEM 消息 markdownText 长度:`, lastSystemItem.markdownText.length);
        console.log(`[Sidebar] 【根因定位】最后一条 SYSTEM 消息内容预览:`, lastSystemItem.markdownText.substring(0, 200));
      } else {
        console.error(`[Sidebar] ⚠️【根因定位】发送前 markdownText 不是字符串！类型:`, typeof lastSystemItem.markdownText);
        if (typeof lastSystemItem.markdownText === 'object' && lastSystemItem.markdownText !== null) {
          console.error(`[Sidebar] 【根因定位】markdownText 对象的键:`, Object.keys(lastSystemItem.markdownText));
          console.error(`[Sidebar] 【根因定位】markdownText 对象内容:`, JSON.stringify(lastSystemItem.markdownText, null, 2));
        }
      }
      console.log(`[Sidebar] 【根因定位】历史记录总数:`, sanitizedHistory.length);
    }
    
    // 【根因定位】检查所有 SYSTEM 消息的 markdownText 类型
    const systemItems = sanitizedHistory.filter(item => item.entity === 'SYSTEM');
    systemItems.forEach((item, idx) => {
      if (typeof item.markdownText !== 'string') {
        console.error(`[Sidebar] ⚠️【根因定位】发送前 SYSTEM 消息 ${idx} 的 markdownText 不是字符串！`, {
          index: idx,
          itemId: item.id,
          markdownTextType: typeof item.markdownText,
          markdownTextValue: item.markdownText,
          markdownTextStringified: typeof item.markdownText === 'object' && item.markdownText !== null
            ? JSON.stringify(item.markdownText).substring(0, 300)
            : String(item.markdownText).substring(0, 300)
        });
      }
    });

    // 【根因定位】记录即将发送的消息结构
    const lastSystemItemContainsObjectObject = lastSystemItem && typeof lastSystemItem.markdownText === 'string' 
      ? lastSystemItem.markdownText.includes('[object Object]')
      : false;
    
    console.log(`[Sidebar] 【根因定位】准备发送消息给前端`, {
      type,
      historyLength: sanitizedHistory.length,
      systemItemsCount: systemItems.length,
      lastSystemItemMarkdownTextType: lastSystemItem ? typeof lastSystemItem.markdownText : 'N/A',
      lastSystemItemMarkdownTextLength: lastSystemItem && typeof lastSystemItem.markdownText === 'string' 
        ? lastSystemItem.markdownText.length 
        : 0,
      lastSystemItemContainsObjectObject: lastSystemItemContainsObjectObject,
      lastSystemItemMarkdownTextPreview: lastSystemItem && typeof lastSystemItem.markdownText === 'string'
        ? lastSystemItem.markdownText.substring(0, 200)
        : 'N/A'
    });
    
    // 【业务修复】如果包含 [object Object]，记录详细错误
    if (lastSystemItemContainsObjectObject) {
      console.error(`[Sidebar] ⚠️【业务修复】准备发送的消息包含 [object Object]！`, {
        type,
        lastSystemItemId: lastSystemItem?.id,
        lastSystemItemMarkdownText: lastSystemItem?.markdownText,
        lastSystemItemMarkdownTextLength: typeof lastSystemItem?.markdownText === 'string' ? lastSystemItem.markdownText.length : 0,
        // 检查 this.geminiHistory 中的原始值
        originalSystemItem: this.geminiHistory.find(item => item.id === lastSystemItem?.id),
        originalSystemItemMarkdownText: this.geminiHistory.find(item => item.id === lastSystemItem?.id)?.markdownText,
        originalSystemItemMarkdownTextType: typeof this.geminiHistory.find(item => item.id === lastSystemItem?.id)?.markdownText
      });
    }

    // 【溯源追踪】在发送前记录完整的消息内容，特别是 SYSTEM 消息的 markdownText
    const systemItemsInMessage = sanitizedHistory.filter(item => item.entity === 'SYSTEM');
    systemItemsInMessage.forEach((item, idx) => {
      console.log(`[Sidebar] 【溯源追踪】准备发送 SYSTEM 消息 ${idx} 给前端`, {
        index: idx,
        itemId: item.id,
        markdownTextType: typeof item.markdownText,
        markdownTextLength: typeof item.markdownText === 'string' ? item.markdownText.length : 0,
        markdownTextPreview: typeof item.markdownText === 'string' 
          ? item.markdownText.substring(0, 200) 
          : String(item.markdownText).substring(0, 200),
        markdownTextContainsObjectObject: typeof item.markdownText === 'string' && item.markdownText.includes('[object Object]'),
        // 【溯源追踪】检查 this.geminiHistory 中的原始值
        originalInGeminiHistory: this.geminiHistory.find(orig => orig.id === item.id)?.markdownText,
        originalInGeminiHistoryType: typeof this.geminiHistory.find(orig => orig.id === item.id)?.markdownText,
        originalInGeminiHistoryContainsObjectObject: typeof this.geminiHistory.find(orig => orig.id === item.id)?.markdownText === 'string' 
          && this.geminiHistory.find(orig => orig.id === item.id)!.markdownText.includes('[object Object]'),
        fullItem: item
      });
    });
    
    await webview.postMessage({
      type,
      history: sanitizedHistory,
      errorMessage
    });
    
    // 【根因定位】发送后记录
    console.log(`[Sidebar] 【根因定位】消息已发送给前端`, {
      type,
      historyLength: sanitizedHistory.length,
      systemItemsCount: systemItemsInMessage.length,
      systemItemsWithObjectObject: systemItemsInMessage.filter(item => 
        typeof item.markdownText === 'string' && item.markdownText.includes('[object Object]')
      ).length
    });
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
    // 使用 map 方法，只更新匹配的文件，保持其他文件状态不变
    workspaceChange.files = workspaceChange.files.map((file: WorkspaceChangeFile) => {
      const matched = files.find((f) => f.filePath === file.filePath);
      if (matched) {
        return {
          ...file,
          accepted: true,
          rejected: false
        };
      }
      // 保持其他文件的状态不变
      return file;
    });

    this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');
  }

  /**
   * 格式化工具执行状态为友好的文本
   */
  private formatToolExecutionStatus(
    toolStatus: Array<{ toolName: string; status: 'executing' | 'completed' | 'failed' }>
  ): string {
    if (toolStatus.length === 0) {
      return '';
    }

    const statusLines: string[] = [];
    const toolNameMap: Record<string, string> = {
      'read_file': '读取文件',
      'list_files': '列出文件',
      'apply_code_changes': '应用代码变更',
      'execute_command': '执行命令',
      'analyze_code_with_llm': '分析代码',
      'search_code': '搜索代码'
    };

    toolStatus.forEach(({ toolName, status }) => {
      const displayName = toolNameMap[toolName] || toolName;
      if (status === 'executing') {
        statusLines.push(`🔄 正在执行：${displayName}...`);
      } else if (status === 'completed') {
        statusLines.push(`✅ ${displayName} 执行完成`);
      } else if (status === 'failed') {
        statusLines.push(`❌ ${displayName} 执行失败`);
      }
    });

    return statusLines.join('\n');
  }

  private markWorkspaceChangeAsRejected(
    chatSectionId: string | undefined,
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
    // 使用 map 方法，只更新匹配的文件，保持其他文件状态不变
    workspaceChange.files = workspaceChange.files.map((file: WorkspaceChangeFile) => {
      const matched = files.find((f) => f.filePath === file.filePath);
      if (matched) {
        return {
          ...file,
          accepted: false,
          rejected: true
        };
      }
      // 保持其他文件的状态不变
      return file;
    });

    this.emitGeminiHistoryUpdate('STREAM_CHAT_HISTORY');
  }

}

// 类型定义
type GeminiHistoryItem = Record<string, unknown> & {
  id: string;
  entity: 'USER' | 'ASSISTANT' | 'SYSTEM';
  markdownText: string;
  chatSectionId: string;
  timestamp: string;
  workspaceChange?: {
    files: WorkspaceChangeFile[];
  };
  agentMessages?: unknown[];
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

export class AICodingSidebarViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'aicodingMainView';
  public static currentProvider: AICodingSidebarViewProvider | undefined;
  private _view?: vscode.WebviewView;
  private _webviewManager?: SidebarWebviewManager;

  constructor(private readonly _context: vscode.ExtensionContext) {
    AICodingSidebarViewProvider.currentProvider = this;
  }

  public static postProjectSnapshot(snapshot: ProjectSnapshot) {
    if (AICodingSidebarViewProvider.currentProvider?._webviewManager) {
      AICodingSidebarViewProvider.currentProvider._webviewManager.sendProjectSnapshot(snapshot);
    }
  }

  public static postProjectSnapshotError(error: string) {
    if (AICodingSidebarViewProvider.currentProvider?._webviewManager) {
      AICodingSidebarViewProvider.currentProvider._webviewManager.sendProjectSnapshotError(error);
    }
  }

  public static postMockHistorySample() {
    if (AICodingSidebarViewProvider.currentProvider?._webviewManager) {
      // TODO: 实现 mock 历史记录
    }
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ) {
    this._view = webviewView;

    // 创建 Webview 管理器
    this._webviewManager = new SidebarWebviewManager(
      this._context.extensionUri,
      webviewView
    );

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        this._context.extensionUri,
        vscode.Uri.joinPath(this._context.extensionUri, 'media')
      ]
    };

    webviewView.webview.html = this._webviewManager.getHtmlForWebview(webviewView.webview);
    
    // 确保 WebviewView 默认可见（而不是折叠或隐藏）
    // WebviewView 在侧边栏的独立视图容器中，与代码编辑区完全隔离
    // 显式显示 WebviewView
    webviewView.show?.(true); // true 表示保留焦点
    
    // 如果视图已经可见，立即初始化连接检查
    if (webviewView.visible) {
      this._webviewManager.handleCheckConnection();
    } else {
      // 如果视图不可见，监听可见性变化
      webviewView.onDidChangeVisibility(() => {
        if (webviewView.visible && this._webviewManager) {
          this._webviewManager.handleCheckConnection();
        }
      });
    }

    // 处理来自 Webview 的消息（新版 Gemini 消息格式）
    webviewView.webview.onDidReceiveMessage(
      async (message) => {
        if (!this._webviewManager) {
          return;
        }

        // 尝试作为新版 Gemini 消息处理
        const handled = await this._webviewManager.handleGeminiMessage(message);
        if (handled) {
          return;
        }

        // 兼容旧版消息格式
        if (message.command) {
        switch (message.command) {
          case 'sendChatMessage':
            await this._webviewManager.handleChatMessage(message.message);
            return;

          case 'executeAction':
            await this._webviewManager.handleExecuteAction(message);
            return;

          case 'checkConnection':
            await this._webviewManager.handleCheckConnection();
            return;

          case 'generateProjectSnapshot':
            await this.handleGenerateProjectSnapshot();
            return;
          }
        }
      },
      null,
      this._context.subscriptions
    );

    // 当视图可见时，检查连接状态
    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible && this._webviewManager) {
        // 当视图变为可见时，确保会话界面已初始化
        this._webviewManager.handleCheckConnection();
        console.log('[SidebarView] WebviewView 变为可见');
      } else {
        console.log('[SidebarView] WebviewView 变为不可见');
      }
    });
    
    // 如果视图当前不可见，尝试显示它
    if (!webviewView.visible) {
      console.log('[SidebarView] WebviewView 当前不可见，尝试显示');
      webviewView.show?.(true);
    } else {
      console.log('[SidebarView] WebviewView 当前可见');
    }
  }

  private async handleGenerateProjectSnapshot() {
    if (!this._view) {
      return;
    }

    try {
      const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      if (!workspaceRoot) {
        vscode.window.showWarningMessage('当前没有打开的工作区，无法生成项目快照。');
        return;
      }

      const response = await localService.generateProjectSnapshot({ save: true, workspaceRoot });
      this.sendProjectSnapshot(response.snapshot);
      
      vscode.window.showInformationMessage('项目快照已生成');
    } catch (error: any) {
      vscode.window.showErrorMessage(`生成项目快照失败: ${error.message}`);
      this.sendProjectSnapshotError(error.message || '未知错误');
    }
  }

  public sendProjectSnapshot(snapshot: ProjectSnapshot) {
    if (this._webviewManager) {
      this._webviewManager.sendProjectSnapshot(snapshot);
    }
  }

  public sendProjectSnapshotError(error: string) {
    if (this._webviewManager) {
      this._webviewManager.sendProjectSnapshotError(error);
    }
  }
}


