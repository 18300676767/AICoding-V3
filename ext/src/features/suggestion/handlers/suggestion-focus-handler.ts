/**
 * 代码提示焦点处理器
 * 
 * 处理焦点跟踪和 3 秒计时
 */

import { IModule, ModuleContext } from '../../../core/types';
import * as vscode from 'vscode';

/**
 * 焦点状态
 */
interface FocusState {
  editor: vscode.TextEditor | null;
  position: vscode.Position | null;
  startTime: number | null;
  timer: NodeJS.Timeout | null;
}

/**
 * 代码提示焦点处理器
 */
export class SuggestionFocusHandler implements IModule {
  name = 'suggestion-focus-handler';
  version = '1.0.0';

  private context: ModuleContext | null = null;
  private focusState: FocusState = {
    editor: null,
    position: null,
    startTime: null,
    timer: null,
  };
  private disposables: vscode.Disposable[] = [];
  private focusDuration: number = 3000; // 默认 3 秒

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 读取配置
    const config = context.vscode.workspace.getConfiguration('aicoding');
    this.focusDuration = config.get('editor.codeSuggestion.focusDuration', 3000);

    // 监听编辑器焦点变化
    const onDidChangeActiveTextEditor = context.vscode.window.onDidChangeActiveTextEditor(
      (editor) => this.handleEditorChange(editor)
    );

    // 监听光标位置变化
    const onDidChangeTextEditorSelection = context.vscode.window.onDidChangeTextEditorSelection(
      (event) => this.handleSelectionChange(event)
    );

    this.disposables.push(onDidChangeActiveTextEditor, onDidChangeTextEditorSelection);

    // 初始化当前编辑器
    const currentEditor = context.vscode.window.activeTextEditor;
    if (currentEditor) {
      this.handleEditorChange(currentEditor);
    }
  }

  async destroy(): Promise<void> {
    this.clearTimer();
    this.disposables.forEach(d => d.dispose());
    this.disposables = [];
  }

  /**
   * 处理编辑器变化
   */
  private handleEditorChange(editor: vscode.TextEditor | undefined): void {
    // 重置之前的焦点状态
    this.resetFocus();

    if (!editor) {
      return;
    }

    // 开始新的焦点跟踪
    this.focusState.editor = editor;
    this.focusState.position = editor.selection.active;
    this.startFocusTimer();
  }

  /**
   * 处理选择变化
   */
  private handleSelectionChange(event: vscode.TextEditorSelectionChangeEvent): void {
    const editor = event.textEditor;
    const position = event.selections[0]?.active;

    if (!position) {
      return;
    }

    // 如果编辑器或位置发生变化，重置计时
    if (
      this.focusState.editor !== editor ||
      !this.focusState.position ||
      !this.focusState.position.isEqual(position)
    ) {
      this.resetFocus();
      this.focusState.editor = editor;
      this.focusState.position = position;
      this.startFocusTimer();
    }
  }

  /**
   * 开始焦点计时
   */
  private startFocusTimer(): void {
    this.clearTimer();

    this.focusState.startTime = Date.now();

    this.focusState.timer = setTimeout(() => {
      if (this.context && this.focusState.editor && this.focusState.position) {
        // 聚焦时间达到要求，发送事件
        this.context.eventBus.emit('suggestion:focus:ready', {
          editor: this.focusState.editor,
          position: this.focusState.position,
        });
      }
    }, this.focusDuration);
  }

  /**
   * 重置焦点状态
   */
  private resetFocus(): void {
    this.clearTimer();
    this.focusState.startTime = null;
    this.focusState.position = null;

    if (this.context) {
      this.context.eventBus.emit('suggestion:focus:reset');
    }
  }

  /**
   * 清除计时器
   */
  private clearTimer(): void {
    if (this.focusState.timer) {
      clearTimeout(this.focusState.timer);
      this.focusState.timer = null;
    }
  }

  /**
   * 检查是否已聚焦足够时间
   */
  isFocusReady(): boolean {
    if (!this.focusState.startTime) {
      return false;
    }

    const elapsed = Date.now() - this.focusState.startTime;
    return elapsed >= this.focusDuration;
  }

  /**
   * 获取当前焦点状态
   */
  getFocusState(): FocusState {
    return { ...this.focusState };
  }
}

