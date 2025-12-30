/**
 * 编辑器上下文服务
 * 
 * 收集编辑器上下文信息，包括：
 * - 选中文本
 * - 光标位置
 * - 函数签名
 * - 类定义
 * - 导入语句
 * - 代码范围
 */

import { ModuleContext } from '../../../core/types';
import * as vscode from 'vscode';

/**
 * 编辑器上下文信息
 */
export interface EditorContext {
  /** 当前文件路径 */
  filePath: string;
  
  /** 文件语言类型 */
  language: string;
  
  /** 选中文本 */
  selectedText: string;
  
  /** 光标位置 */
  cursorPosition: {
    line: number;
    character: number;
  };
  
  /** 当前行代码 */
  currentLine: string;
  
  /** 函数签名（如果光标在函数内） */
  functionSignature?: string;
  
  /** 类定义（如果光标在类内） */
  classDefinition?: string;
  
  /** 导入语句 */
  imports: string[];
  
  /** 代码块范围 */
  codeRange?: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
}

/**
 * 编辑器上下文服务类
 */
export class EditorContextService {
  private vscode: typeof vscode;

  constructor(context: ModuleContext) {
    this.vscode = context.vscode;
  }

  /**
   * 获取当前编辑器上下文
   * @returns 编辑器上下文信息
   */
  async getContext(): Promise<EditorContext | null> {
    const editor = this.vscode.window.activeTextEditor;
    if (!editor) {
      return null;
    }

    const document = editor.document;
    const selection = editor.selection;
    const cursorPosition = selection.active;

    // 获取选中文本
    const selectedText = document.getText(selection);

    // 获取当前行
    const currentLine = document.lineAt(cursorPosition.line).text;

    // 获取文件语言
    const language = document.languageId;

    // 获取导入语句
    const imports = this.extractImports(document);

    // 获取函数签名（如果光标在函数内）
    const functionSignature = await this.extractFunctionSignature(
      document,
      cursorPosition
    );

    // 获取类定义（如果光标在类内）
    const classDefinition = await this.extractClassDefinition(
      document,
      cursorPosition
    );

    // 获取代码块范围
    const codeRange = this.detectCodeRange(document, cursorPosition);

    return {
      filePath: document.fileName,
      language,
      selectedText,
      cursorPosition: {
        line: cursorPosition.line,
        character: cursorPosition.character,
      },
      currentLine,
      functionSignature,
      classDefinition,
      imports,
      codeRange,
    };
  }

  /**
   * 提取导入语句
   */
  private extractImports(document: vscode.TextDocument): string[] {
    const imports: string[] = [];
    const importRegex = /^(import\s+.*?from\s+['"].*?['"];?|import\s+.*?;?)/gm;

    for (let i = 0; i < Math.min(document.lineCount, 50); i++) {
      const line = document.lineAt(i).text;
      const match = line.match(importRegex);
      if (match) {
        imports.push(match[0].trim());
      }
    }

    return imports;
  }

  /**
   * 提取函数签名
   */
  private async extractFunctionSignature(
    document: vscode.TextDocument,
    position: vscode.Position
  ): Promise<string | undefined> {
    // 简单实现：查找最近的函数定义
    // 实际实现可以使用语言服务器或 AST 解析器
    
    const line = position.line;
    const functionRegex = /(?:function\s+(\w+)|(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?\(|(\w+)\s*:\s*(?:async\s+)?\(|(\w+)\s*\([^)]*\)\s*\{)/;

    // 向上查找函数定义
    for (let i = line; i >= Math.max(0, line - 50); i--) {
      const lineText = document.lineAt(i).text;
      const match = lineText.match(functionRegex);
      if (match) {
        return lineText.trim();
      }
    }

    return undefined;
  }

  /**
   * 提取类定义
   */
  private async extractClassDefinition(
    document: vscode.TextDocument,
    position: vscode.Position
  ): Promise<string | undefined> {
    // 简单实现：查找最近的类定义
    const line = position.line;
    const classRegex = /(?:class\s+\w+|interface\s+\w+|type\s+\w+)/;

    // 向上查找类定义
    for (let i = line; i >= Math.max(0, line - 50); i--) {
      const lineText = document.lineAt(i).text;
      if (classRegex.test(lineText)) {
        return lineText.trim();
      }
    }

    return undefined;
  }

  /**
   * 检测代码块范围
   */
  private detectCodeRange(
    document: vscode.TextDocument,
    position: vscode.Position
  ): { start: vscode.Position; end: vscode.Position } | undefined {
    // 简单实现：检测最近的代码块（由大括号包围）
    const line = position.line;
    let braceCount = 0;
    let startLine = line;
    let endLine = line;

    // 向上查找开始位置
    for (let i = line; i >= 0; i--) {
      const lineText = document.lineAt(i).text;
      const openBraces = (lineText.match(/\{/g) || []).length;
      const closeBraces = (lineText.match(/\}/g) || []).length;
      braceCount += openBraces - closeBraces;
      
      if (braceCount > 0) {
        startLine = i;
      }
      
      if (i === 0 || braceCount === 0) {
        break;
      }
    }

    // 向下查找结束位置
    braceCount = 0;
    for (let i = line; i < document.lineCount; i++) {
      const lineText = document.lineAt(i).text;
      const openBraces = (lineText.match(/\{/g) || []).length;
      const closeBraces = (lineText.match(/\}/g) || []).length;
      braceCount += openBraces - closeBraces;
      
      if (braceCount === 0 && i > line) {
        endLine = i;
        break;
      }
    }

    if (startLine !== endLine) {
      return {
        start: new vscode.Position(startLine, 0),
        end: new vscode.Position(endLine, document.lineAt(endLine).text.length),
      };
    }

    return undefined;
  }

  /**
   * 获取选中文本（如果没有选中，返回光标所在行的代码）
   */
  getSelectedTextOrCurrentLine(): string {
    const editor = this.vscode.window.activeTextEditor;
    if (!editor) {
      return '';
    }

    const selection = editor.selection;
    const document = editor.document;

    // 如果有选中文本，返回选中文本
    if (!selection.isEmpty) {
      return document.getText(selection);
    }

    // 否则返回当前行
    const line = document.lineAt(selection.active.line);
    return line.text;
  }
}

