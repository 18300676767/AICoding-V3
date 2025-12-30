/**
 * 文件操作服务
 * 
 * 提供文件的 CRUD 操作
 */

import { ModuleContext } from '../../../core/types';
import { LocalServiceClient } from '../../../communication/local-service/client';
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

/**
 * 文件操作服务类
 */
export class FileOperationService {
  private context: ModuleContext;
  private localServiceClient: LocalServiceClient | null = null;
  private vscode: typeof vscode;

  constructor(context: ModuleContext) {
    this.context = context;
    this.vscode = context.vscode;

    // 获取 Local Service 客户端
    try {
      this.localServiceClient = context.injector.get<LocalServiceClient>(
        'local-service-client'
      );
    } catch (error) {
      console.warn('[FileOperationService] Local Service client not available, using VS Code API only');
    }
  }

  /**
   * 打开文件
   * @param filePath 文件路径
   * @returns 文档对象
   */
  async openFile(filePath: string): Promise<vscode.TextDocument> {
    const uri = vscode.Uri.file(filePath);
    const document = await this.vscode.workspace.openTextDocument(uri);
    await this.vscode.window.showTextDocument(document);
    return document;
  }

  /**
   * 读取文件内容
   * @param filePath 文件路径
   * @returns 文件内容
   */
  async readFile(filePath: string): Promise<string> {
    // 优先使用 Local Service
    if (this.localServiceClient) {
      try {
        return await this.localServiceClient.readFile(filePath);
      } catch (error) {
        console.warn('[FileOperationService] Local Service read failed, using VS Code API:', error);
      }
    }

    // 回退到 VS Code API
    const uri = this.vscode.Uri.file(filePath);
    const document = await this.vscode.workspace.openTextDocument(uri);
    return document.getText();
  }

  /**
   * 保存文件
   * @param filePath 文件路径
   * @param content 文件内容
   */
  async saveFile(filePath: string, content: string): Promise<void> {
    // 优先使用 Local Service
    if (this.localServiceClient) {
      try {
        await this.localServiceClient.writeFile(filePath, content);
        return;
      } catch (error) {
        console.warn('[FileOperationService] Local Service write failed, using VS Code API:', error);
      }
    }

    // 回退到 VS Code API
    const uri = this.vscode.Uri.file(filePath);
    const document = await this.vscode.workspace.openTextDocument(uri);
    const edit = new this.vscode.WorkspaceEdit();
    edit.replace(uri, new this.vscode.Range(0, 0, document.lineCount, 0), content);
    await this.vscode.workspace.applyEdit(edit);
    await document.save();
  }

  /**
   * 列出文件
   * @param directory 目录路径
   * @param pattern 文件模式（可选）
   * @returns 文件路径数组
   */
  async listFiles(directory: string, pattern?: string): Promise<string[]> {
    // 优先使用 Local Service
    if (this.localServiceClient) {
      try {
        return await this.localServiceClient.listFiles(directory, pattern);
      } catch (error) {
        console.warn('[FileOperationService] Local Service list failed, using VS Code API:', error);
      }
    }

    // 回退到 VS Code API
    const files: string[] = [];
    const uri = this.vscode.Uri.file(directory);

    try {
      const entries = await this.vscode.workspace.fs.readDirectory(uri);
      
      for (const [name, type] of entries) {
        const fullPath = path.join(directory, name);
        
        if (type === vscode.FileType.File) {
          if (!pattern || this.matchPattern(name, pattern)) {
            files.push(fullPath);
          }
        } else if (type === vscode.FileType.Directory) {
          // 递归列出子目录（限制深度）
          const subFiles = await this.listFiles(fullPath, pattern);
          files.push(...subFiles);
        }
      }
    } catch (error) {
      console.error('[FileOperationService] Failed to list files:', error);
    }

    return files;
  }

  /**
   * 创建文件
   * @param filePath 文件路径
   * @param content 初始内容（可选）
   */
  async createFile(filePath: string, content: string = ''): Promise<void> {
    // 确保目录存在
    const dir = path.dirname(filePath);
    await this.ensureDirectoryExists(dir);

    // 创建文件
    const uri = this.vscode.Uri.file(filePath);
    const buffer = Buffer.from(content, 'utf-8');
    await this.vscode.workspace.fs.writeFile(uri, buffer);
  }

  /**
   * 删除文件
   * @param filePath 文件路径
   */
  async deleteFile(filePath: string): Promise<void> {
    const uri = this.vscode.Uri.file(filePath);
    await this.vscode.workspace.fs.delete(uri, { recursive: false });
  }

  /**
   * 确保目录存在
   * @param dirPath 目录路径
   */
  private async ensureDirectoryExists(dirPath: string): Promise<void> {
    const uri = this.vscode.Uri.file(dirPath);
    
    try {
      const stat = await this.vscode.workspace.fs.stat(uri);
      if (stat.type !== vscode.FileType.Directory) {
        throw new Error(`Path exists but is not a directory: ${dirPath}`);
      }
    } catch (error: any) {
      if (error.code === 'FileNotFound') {
        // 目录不存在，创建它
        const parentDir = path.dirname(dirPath);
        if (parentDir !== dirPath) {
          await this.ensureDirectoryExists(parentDir);
        }
        await this.vscode.workspace.fs.createDirectory(uri);
      } else {
        throw error;
      }
    }
  }

  /**
   * 匹配文件模式
   * @param fileName 文件名
   * @param pattern 模式（支持 glob）
   * @returns 是否匹配
   */
  private matchPattern(fileName: string, pattern: string): boolean {
    // 简单的 glob 匹配实现
    const regex = new RegExp(
      '^' + pattern
        .replace(/\./g, '\\.')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.') + '$'
    );
    return regex.test(fileName);
  }

  /**
   * 获取工作区根目录
   * @returns 工作区根目录路径
   */
  getWorkspaceRoot(): string | undefined {
    const folders = this.vscode.workspace.workspaceFolders;
    return folders?.[0]?.uri.fsPath;
  }

  /**
   * 解析相对路径为绝对路径
   * @param relativePath 相对路径
   * @returns 绝对路径
   */
  resolvePath(relativePath: string): string {
    const workspaceRoot = this.getWorkspaceRoot();
    if (workspaceRoot) {
      return path.resolve(workspaceRoot, relativePath);
    }
    return path.resolve(relativePath);
  }
}

