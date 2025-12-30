/**
 * 代码提示 Tab 动作处理器
 * 
 * 处理 Tab 键触发代码提示
 */

import { IModule, ModuleContext } from '../../../core/types';
import { SuggestionFocusHandler } from '../handlers/suggestion-focus-handler';
import { EditorContextService } from '../../editor/services/editor-context-service';
import * as vscode from 'vscode';

/**
 * 代码提示 Tab 动作处理器
 */
export class SuggestionTabActionHandler implements IModule {
  name = 'suggestion-tab-action-handler';
  version = '1.0.0';
  dependencies = ['suggestion-focus-handler', 'editor-context-service'];

  private context: ModuleContext | null = null;
  private focusHandler: SuggestionFocusHandler | null = null;
  private editorContextService: EditorContextService | null = null;
  private disposable: vscode.Disposable | null = null;
  private hasActiveSuggestion: boolean = false;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 获取依赖服务
    try {
      this.focusHandler = context.injector.get<SuggestionFocusHandler>(
        'suggestion-focus-handler'
      );
      this.editorContextService = context.injector.get<EditorContextService>(
        'editor-context-service'
      );
    } catch (error) {
      console.error('[SuggestionTabActionHandler] Failed to get dependencies:', error);
      return;
    }

    // 注册 Tab 键命令
    const disposable = context.vscode.commands.registerCommand(
      'aicoding.codeSuggestion',
      () => this.handleTabKey()
    );

    if (context.extensionContext) {
      context.extensionContext.subscriptions.push(disposable);
    }

    this.disposable = disposable;

    // 监听事件
    context.eventBus.on('suggestion:action:tab', () => this.handleTabKey());
    context.eventBus.on('suggestion:preview', () => {
      this.hasActiveSuggestion = true;
    });
    context.eventBus.on('suggestion:hide', () => {
      this.hasActiveSuggestion = false;
    });
  }

  async destroy(): Promise<void> {
    if (this.disposable) {
      this.disposable.dispose();
      this.disposable = null;
    }
  }

  /**
   * 处理 Tab 键
   */
  private async handleTabKey(): Promise<void> {
    if (!this.context || !this.focusHandler || !this.editorContextService) {
      return;
    }

    const editor = this.context.vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    // 如果已有代码提示预览，应用提示
    if (this.hasActiveSuggestion) {
      this.context.eventBus.emit('suggestion:action:accept');
      return;
    }

    // 检查聚焦时间是否满足要求
    if (!this.focusHandler.isFocusReady()) {
      // 聚焦时间不足，执行默认 Tab 行为
      return;
    }

    // 获取编辑器上下文
    const editorContext = await this.editorContextService.getContext();
    if (!editorContext) {
      return;
    }

    // 触发代码提示生成
    this.context.eventBus.emit('suggestion:trigger', {
      editorContext,
      position: editor.selection.active,
    });
  }
}

