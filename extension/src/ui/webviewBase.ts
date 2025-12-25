/**
 * Webview 基类
 * 提取 panel 和 sidebarView 的公共逻辑
 */

import * as fs from 'fs';
import * as pathModule from 'path';
import * as vscode from 'vscode';
import { localService, ProjectSnapshot, ApplyDiffRequest } from '../communication/local-service';
import { createResource } from '../workflows/resourceManager';
import { loadMockConfig, findBestMatch, mockStreamResponse } from '../utils/mockService';

/**
 * Webview 基类，提供公共的消息处理和工具方法
 */
export abstract class WebviewBase {
  protected _extensionUri: vscode.Uri;

  constructor(extensionUri: vscode.Uri) {
    this._extensionUri = extensionUri;
  }

  /**
   * 获取 webview 实例（由子类实现）
   */
  protected abstract getWebview(): vscode.Webview | undefined;

  /**
   * 生成 HTML 内容
   */
  public getHtmlForWebview(webview: vscode.Webview): string {
    const nonce = this._getNonce();
    const aicodingRoot = vscode.Uri.joinPath(this._extensionUri, 'media', 'aicoding');
    const stylesUri = webview.asWebviewUri(vscode.Uri.joinPath(aicodingRoot, 'styles.css'));
    const mainScriptUri = webview.asWebviewUri(vscode.Uri.joinPath(aicodingRoot, 'main.js'));
    
    const packageJsonPath = pathModule.join(this._extensionUri.fsPath, 'package.json');
    let extensionVersion = '0.0.0';
    try {
      const packageJsonRaw = fs.readFileSync(packageJsonPath, 'utf8');
      const packageJson = JSON.parse(packageJsonRaw);
      extensionVersion = packageJson.version ?? extensionVersion;
    } catch (error) {
      console.warn('[Extension] Failed to read package.json version:', error);
    }

    const parameters = {
      environment: 'vscode-extension',
      extensionVersion,
      featureFlags: {
        enableOfflineDemo: true,
      },
    };
    const parametersJsonEncoded = encodeURIComponent(JSON.stringify(parameters));

    const initialMessages = [
      {
        type: 'READY_STATE_CHANGED',
        state: {
          isChecking: false,
          isLoggedIn: true,
          isProjectConfigured: true,
          isLicensed: true,
          isApiEnabled: true,
          isSubscriptionRequired: false,
          isTierAvailable: true,
          isTierResolved: true,
        },
        tips: ['LOCAL_PREVIEW_TIP'],
      },
      {
        type: 'INITIALIZE_CHAT_COMPLETE',
        history: [],
        releaseNotesMarkdown: '',
        workspaceRootUri: vscode.workspace.workspaceFolders?.[0]?.uri.toString() ?? 'file:///local-workspace',
      },
    ];
    const initialMessagesJson = JSON.stringify(initialMessages);

    return /* html */ `
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src ${webview.cspSource}; connect-src ${webview.cspSource}; img-src ${webview.cspSource} https: data:;">
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="stylesheet" href="${stylesUri.toString()}" />
    <script nonce="${nonce}">
      window.initialMessages = ${initialMessagesJson};
    </script>
  </head>
  <body>
    <div id="chat-root"></div>
    <script type="module" nonce="${nonce}" src="${mainScriptUri.toString()}"></script>
  </body>
</html>`;
  }

  /**
   * 生成 Nonce（用于 CSP）
   */
  protected _getNonce(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 生成 TraceId
   */
  protected generateTraceId(): string {
    return `trace-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 处理聊天消息
   */
  public async handleChatMessage(userMessage: string): Promise<void> {
    const webview = this.getWebview();
    if (!webview) {
      return;
    }

    try {
      // 显示"思考中"状态
      const extensionUriStr = webview.asWebviewUri(this._extensionUri).toString();
      const imgBaseUri = webview.asWebviewUri(
        vscode.Uri.joinPath(this._extensionUri, 'src', 'img')
      ).toString();
      webview.postMessage({
        command: 'chatStreamStart',
        extensionUri: extensionUriStr,
        imgBaseUri: imgBaseUri
      });

      // 尝试使用 mock 数据
      const mockConfig = loadMockConfig(this._extensionUri.fsPath);
      if (mockConfig) {
        console.log('[WebviewBase] Mock config loaded, searching for match...');
        const mockMatch = findBestMatch(userMessage, mockConfig);
        if (mockMatch) {
          console.log(`[WebviewBase] Using mock response: ${mockMatch.id}`);
          // 使用 mock 数据，模拟流式输出
          let fullMessage = '';
          for await (const chunk of mockStreamResponse(mockMatch.answer)) {
            fullMessage += chunk;
            
            // 实时更新显示
            webview.postMessage({
              command: 'chatStreamChunk',
              text: chunk,
              fullText: fullMessage,
              extensionUri: extensionUriStr,
              imgBaseUri: imgBaseUri
            });
          }

          // 流式完成
          webview.postMessage({
            command: 'chatStreamEnd',
            text: fullMessage,
            extensionUri: extensionUriStr,
            imgBaseUri: imgBaseUri
          });
          return;
        } else {
          console.log('[WebviewBase] No mock match found for user message');
        }
      } else {
        console.log('[WebviewBase] Mock config not available or failed to load');
      }

      // 如果没有找到 mock 匹配，尝试使用真实服务（可选）
      // 如果 mock 已启用但没有匹配，返回提示信息
      if (mockConfig?.enabled) {
        const errorMessage = '未找到匹配的 mock 数据。\n\n提示：\n1. 检查 mock.conf 配置文件格式是否正确\n2. 尝试使用更接近 mock 数据中的问题描述\n3. 或添加新的对话示例到 mock.conf\n\n当前可用的 mock 问题：\n' + 
          mockConfig.conversations.map((c, i) => `${i + 1}. ${c.question.substring(0, 50)}...`).join('\n');
        webview.postMessage({
          command: 'chatStreamError',
          text: errorMessage
        });
        webview.postMessage({ command: 'chatEnableControls' });
        return;
      }

      // 如果 mock 未启用，使用真实服务
      let fullMessage = '';
      const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      
      // 获取当前打开的文件信息
      const openFiles = await this.getOpenFilesInfo(workspaceRoot);
      
      for await (const chunk of localService.chatStream({
        message: userMessage,
        traceId: this.generateTraceId(),
        workspaceRoot,
        openFiles
      })) {
        fullMessage += chunk;
        
        // 实时更新显示
        webview.postMessage({
          command: 'chatStreamChunk',
          text: chunk,
          fullText: fullMessage,
          extensionUri: extensionUriStr,
          imgBaseUri: imgBaseUri
        });
      }

      // 流式完成
      webview.postMessage({
        command: 'chatStreamEnd',
        text: fullMessage,
        extensionUri: extensionUriStr,
        imgBaseUri: imgBaseUri
      });
    } catch (error: any) {
      // 错误处理
      let errorMessage = '抱歉，AI 服务暂时不可用。';
      
      if (error.message && error.message.includes('Ollama')) {
        errorMessage = `Ollama 服务未启动。\n\n请确保：\n1. 已安装 Ollama (https://ollama.ai)\n2. 已下载模型: ollama pull llama3.1:8b\n3. Ollama 服务正在运行`;
      } else if (error.message) {
        errorMessage = `错误: ${error.message}`;
      }

      // 如果流式已经开始，先结束流式状态，然后显示错误消息
      webview.postMessage({
        command: 'chatStreamError',
        text: errorMessage
      });
      webview.postMessage({ command: 'chatEnableControls' });
    }
  }

  /**
   * 检查连接状态
   */
  public async handleCheckConnection(): Promise<void> {
    const webview = this.getWebview();
    if (!webview) {
      return;
    }

    try {
      const health = await localService.healthCheck();
      let statusText = `✅ 本地服务已连接`;
      
      // 检查 LLM 服务状态
      try {
        const llmStatus = await localService.getLLMStatus();
        if (llmStatus.available) {
          statusText += ` | ✅ LLM 已就绪 (${llmStatus.defaultModel})`;
        } else {
          statusText += ` | ⚠️ LLM 未就绪`;
        }
      } catch (llmError) {
        statusText += ` | ⚠️ LLM 检查失败`;
      }
      
      webview.postMessage({
        command: 'updateStatus',
        text: statusText
      });
    } catch (error: any) {
      webview.postMessage({
        command: 'updateStatus',
        text: `❌ 本地服务未连接: ${error.message}`
      });
    }
  }

  /**
   * 从 diff 内容中提取文件内容
   * @param diffContent - diff 格式的字符串
   * @returns 提取的文件内容
   */
  private extractContentFromDiff(diffContent: string): string {
    if (!diffContent) {
      return '';
    }

    const lines = diffContent.split('\n');
    const contentLines: string[] = [];
    let inHunk = false;
    let foundHunk = false;

    for (const line of lines) {
      // 跳过 diff 头部信息
      if (line.startsWith('diff --git') || 
          line.startsWith('index ') ||
          line.startsWith('--- a/') || 
          line.startsWith('--- /dev/null') ||
          line.startsWith('+++ b/') ||
          line.startsWith('+++ /dev/null')) {
        continue;
      }

      // 检测 hunk 头（@@ -start,count +start,count @@）
      if (line.startsWith('@@') && line.includes('@@')) {
        inHunk = true;
        foundHunk = true;
        continue;
      }

      // 处理 hunk 内的内容
      if (inHunk || !foundHunk) {
        // 提取新增的行（以 + 开头，但不是 +++）
        if (line.startsWith('+') && !line.startsWith('+++')) {
          contentLines.push(line.substring(1)); // 去掉 + 前缀
        } else if (line.startsWith(' ') && foundHunk) {
          // 保留上下文行（以空格开头，仅在 hunk 内）
          contentLines.push(line.substring(1));
        } else if (!foundHunk && !line.startsWith('-') && !line.startsWith('+') && line.trim() !== '') {
          // 如果没有找到 hunk，且不是 diff 标记行，可能是普通代码
          contentLines.push(line);
        }
        // 忽略删除的行（以 - 开头，但不是 ---）
      }
    }

    // 如果没有找到任何内容，尝试简单提取所有非 diff 标记行
    if (contentLines.length === 0) {
      for (const line of lines) {
        // 跳过所有 diff 标记行
        if (!line.startsWith('diff') && 
            !line.startsWith('---') && 
            !line.startsWith('+++') && 
            !line.startsWith('@@') &&
            !line.startsWith('index ') &&
            line.trim() !== '') {
          // 如果是 + 行，去掉 + 前缀；否则直接添加
          if (line.startsWith('+')) {
            contentLines.push(line.substring(1));
          } else if (!line.startsWith('-')) {
            contentLines.push(line);
          }
        }
      }
    }

    return contentLines.join('\n');
  }

  /**
   * 处理执行操作（创建文件/目录等）
   */
  public async handleExecuteAction(message: any): Promise<void> {
    const webview = this.getWebview();
    if (!webview) {
      return;
    }

    const { action, path, content, resourceType, command } = message;
    const traceId = this.generateTraceId();
    
    try {
      if (action === 'create_file' || action === 'create_resource') {
        const type = resourceType === 'directory' ? 'directory' : 'file';
        
        // 通知 webview 开始处理
        webview.postMessage({
          command: 'actionStarted',
          action: action,
          path: path
        });
        
        const result = await createResource({
          type: type,
          path: path,
          content: content || '',
          traceId: traceId,
          requireConfirmation: false, // 从按钮点击的，不需要再次确认
          showOutput: true
        });
        
        // 通知 webview 操作完成
        webview.postMessage({
          command: 'actionCompleted',
          action: action,
          path: path,
          success: true,
          message: result.message
        });
        
        // 显示成功消息
        vscode.window.showInformationMessage(result.message);
      } else if (action === 'accept_diff') {
        // 处理接受 diff 更改
        if (!path) {
          throw new Error('文件路径不能为空');
        }

        // 检查文件是否存在，决定是创建还是修改
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceRoot) {
          throw new Error('当前没有打开的工作区');
        }

        // 使用统一的路径工具函数
        const { normalizeRelativePath, resolveFilePath } = await import('../utils/pathUtils');
        const filePath = normalizeRelativePath(path);
        const fullPath = resolveFilePath(filePath, workspaceRoot);
        const fileExists = fs.existsSync(fullPath);

        // 移除确认对话框，直接保存
        // 通知 webview 开始处理
        webview.postMessage({
          command: 'actionStarted',
          action: action,
          path: path
        });

        // 从 diff 内容中提取实际文件内容
        const fileContent = this.extractContentFromDiff(content || '');

        // 构建 applyDiff 请求
        const applyRequest: ApplyDiffRequest = {
          changes: [
            {
              op: fileExists ? 'modify' : 'create',
              path: filePath,
              content: fileContent
            }
          ],
          atomic: true,
          createSnapshot: true,
          traceId: traceId,
          workspaceRoot: workspaceRoot
        };

        // 应用更改
        const applyResponse = await localService.applyDiff(applyRequest);

        if (applyResponse.conflicts.length > 0) {
          throw new Error('存在冲突: ' + applyResponse.conflicts.join('; '));
        }

        const successMessage = fileExists 
          ? `文件 ${filePath} 已更新` 
          : `文件 ${filePath} 已创建`;

        // 通知 webview 操作完成
        webview.postMessage({
          command: 'actionCompleted',
          action: action,
          path: path,
          success: true,
          message: successMessage
        });

        // 显示成功消息
        vscode.window.showInformationMessage(successMessage);

        // 刷新文件资源管理器（可选）
        vscode.commands.executeCommand('workbench.files.action.refreshFilesExplorer');
      } else if (action === 'reject_block') {
        // 前端自行处理 UI 移除，这里不做后端操作，仅回执完成
        webview.postMessage({
          command: 'actionCompleted',
          action,
          path,
          success: true,
          message: '已忽略本次生成内容'
        });
      } else if (action === 'run_command') {
        // 处理运行命令 - 使用 VS Code 内置终端
        if (!command && !content) {
          throw new Error('命令内容不能为空');
        }

        const commandToRun = command || content;

        // 通知 webview 开始处理
        webview.postMessage({
          command: 'actionStarted',
          action: action,
          path: commandToRun
        });

        try {
          // 获取工作区根目录
          const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
          const cwd = workspaceFolder?.uri.fsPath;

          // 创建或获取终端
          let terminal = vscode.window.activeTerminal;
          if (!terminal) {
            // 如果没有活动终端，创建一个新的
            terminal = vscode.window.createTerminal({
              name: 'AICoding',
              cwd: cwd
            });
          }

          // 在终端中执行命令
          terminal.sendText(commandToRun);
          terminal.show(true); // 显示终端并聚焦

          // 通知 webview 操作完成（终端执行是异步的，无法立即获取结果）
          webview.postMessage({
            command: 'actionCompleted',
            action: action,
            path: commandToRun,
            success: true,
            message: `命令已在终端中执行: ${commandToRun}\n请查看终端输出获取结果。`
          });

          vscode.window.showInformationMessage(`命令已在终端中执行: ${commandToRun}`);
        } catch (error: any) {
          const errorMessage = error.message || String(error);
          throw new Error(`命令执行失败: ${errorMessage}`);
        }
      } else {
        throw new Error(`未知的操作类型: ${action}`);
      }
    } catch (error: any) {
      const errorMessage = error?.message || String(error);
      
      // 通知 webview 操作失败
      webview.postMessage({
        command: 'actionCompleted',
        action: action,
        path: path,
        success: false,
        message: errorMessage
      });
      
      vscode.window.showErrorMessage(`操作失败: ${errorMessage}`);
    }
  }

  /**
   * 发送项目快照
   */
  public sendProjectSnapshot(snapshot: ProjectSnapshot): void {
    const webview = this.getWebview();
    if (webview) {
      webview.postMessage({
        command: 'projectSnapshot',
        snapshot
      });
      const summaryHtml = this.buildSnapshotSummary(snapshot);
      const snapshotPayload = this.buildSnapshotPayload(snapshot);
      webview.postMessage({
        type: 'WORKSPACE_SNAPSHOT_UPDATED',
        summaryHtml,
        snapshot: snapshotPayload,
        body: { summaryHtml, snapshot: snapshotPayload }
      });
    }
  }

  /**
   * 发送项目快照错误
   */
  public sendProjectSnapshotError(error: string): void {
    const webview = this.getWebview();
    if (webview) {
      webview.postMessage({
        command: 'projectSnapshotError',
        error
      });
    }
  }

  protected buildSnapshotSummary(snapshot: ProjectSnapshot): string {
    const overview = snapshot.overview;
    const importantFiles = snapshot.importantFiles?.slice(0, 5) ?? [];
    return `
      <div class="snapshot-summary">
        <p><strong>生成时间：</strong>${snapshot.generatedAt}</p>
        <ul>
          <li>总文件：${overview.totalFiles}</li>
          <li>代码文件：${overview.codeFiles}</li>
          <li>文档：${overview.docFiles}</li>
          <li>配置：${overview.configFiles}</li>
        </ul>
        ${
          importantFiles.length
            ? `<p><strong>重要文件：</strong><br>${importantFiles
                .map((file) => `<span>${file}</span>`)
                .join('<br>')}</p>`
            : ''
        }
      </div>
    `;
  }

  protected buildSnapshotPayload(snapshot: ProjectSnapshot) {
    return {
      generatedAt: snapshot.generatedAt,
      languages: snapshot.languages,
      overview: snapshot.overview,
      importantFiles: snapshot.importantFiles?.slice(0, 5) ?? [],
      dependencies: snapshot.dependencies,
      topDirectories: snapshot.topDirectories?.slice(0, 5) ?? []
    };
  }

  /**
   * 获取当前打开的文件信息
   */
  protected async getOpenFilesInfo(workspaceRoot?: string): Promise<Array<{ path: string; content: string; language?: string }>> {
    const openFiles: Array<{ path: string; content: string; language?: string }> = [];
    
    if (!workspaceRoot) {
      console.log('[WebviewBase] 未找到工作区根目录，无法获取打开的文件信息');
      return openFiles;
    }

    // 获取所有打开的文本编辑器
    const visibleEditors = vscode.window.visibleTextEditors;
    console.log(`[WebviewBase] 检测到 ${visibleEditors.length} 个打开的编辑器`);
    
    for (const editor of visibleEditors) {
      const document = editor.document;
      
      // 只处理工作区内的文件
      if (document.uri.scheme === 'file' && document.uri.fsPath.startsWith(workspaceRoot)) {
        try {
          const filePath = document.uri.fsPath;
          const content = document.getText();
          const language = document.languageId;
          
          // 只读取代码文件，忽略过大的文件（超过 100KB）
          if (content.length < 100 * 1024) {
            const relativePath = filePath.replace(workspaceRoot, '').replace(/^[\\/]/, '');
            openFiles.push({
              path: filePath,
              content: content,
              language: language !== 'plaintext' ? language : undefined
            });
            console.log(`[WebviewBase] 已添加打开的文件: ${relativePath} (${language}, ${content.length} 字符)`);
          } else {
            const relativePath = filePath.replace(workspaceRoot, '').replace(/^[\\/]/, '');
            console.log(`[WebviewBase] 跳过过大的文件: ${relativePath} (${content.length} 字符，超过 100KB)`);
          }
        } catch (error) {
          // 忽略无法读取的文件
          console.warn('[WebviewBase] Failed to read file:', document.uri.fsPath, error);
        }
      } else {
        const filePath = document.uri.fsPath;
        console.log(`[WebviewBase] 跳过非工作区文件: ${filePath} (scheme: ${document.uri.scheme})`);
      }
    }

    console.log(`[WebviewBase] 总共获取到 ${openFiles.length} 个打开的文件信息`);
    return openFiles;
  }
}

