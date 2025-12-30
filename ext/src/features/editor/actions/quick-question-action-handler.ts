/**
 * 快速问答动作处理器
 * 
 * 处理 Ctrl+Shift+K 快捷键触发的快速问答功能
 */

import { IModule, ModuleContext } from '../../../core/types';
import { EditorContextService } from '../services/editor-context-service';
import * as vscode from 'vscode';

/**
 * 快速问答动作处理器
 */
export class QuickQuestionActionHandler implements IModule {
  name = 'quick-question-action-handler';
  version = '1.0.0';
  dependencies = ['editor-context-service'];

  private context: ModuleContext | null = null;
  private editorContextService: EditorContextService | null = null;
  private disposable: vscode.Disposable | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 获取编辑器上下文服务
    try {
      this.editorContextService = context.injector.get<EditorContextService>(
        'editor-context-service'
      );
    } catch {
      // 如果服务未注册，创建新实例
      this.editorContextService = new EditorContextService(context);
      context.injector.register('editor-context-service', this.editorContextService);
    }

    // 注册命令
    const disposable = context.vscode.commands.registerCommand(
      'aicoding.quickQuestion',
      () => this.handleQuickQuestion()
    );

    // 注册到扩展上下文
    if (context.extensionContext) {
      context.extensionContext.subscriptions.push(disposable);
    }

    this.disposable = disposable;

    // 监听事件
    context.eventBus.on('editor:action:quick-question', this.handleQuickQuestion.bind(this));
  }

  async destroy(): Promise<void> {
    if (this.disposable) {
      this.disposable.dispose();
      this.disposable = null;
    }
  }

  /**
   * 处理快速问答
   */
  private async handleQuickQuestion(): Promise<void> {
    if (!this.context || !this.editorContextService) {
      return;
    }

    const editorContext = await this.editorContextService.getContext();
    if (!editorContext) {
      this.context.vscode.window.showWarningMessage('请先打开一个文件');
      return;
    }

    // 显示输入框
    const question = await this.context.vscode.window.showInputBox({
      prompt: '请输入您的问题',
      placeHolder: '例如：优化这段代码、添加注释、解释功能等',
      ignoreFocusOut: true,
    });

    if (!question) {
      return;
    }

    // 发送事件，由聊天模块处理
    this.context.eventBus.emit('chat:action:quick-question', {
      question,
      context: editorContext,
    });

    // 显示提示
    this.context.vscode.window.showInformationMessage(
      `问题已提交：${question.substring(0, 50)}${question.length > 50 ? '...' : ''}`
    );
  }
}

