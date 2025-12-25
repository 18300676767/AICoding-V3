import * as vscode from 'vscode';
import { localService, PreviewDiffRequest, ApplyDiffRequest } from '../communication/local-service';
import { outputChannel } from '../utils/output';

export interface CreateResourceOptions {
  type: 'file' | 'directory';
  path: string;
  content?: string;
  traceId: string;
  requireConfirmation?: boolean;
  showOutput?: boolean;
}

export interface CreateResourceResult {
  label: string;
  message: string;
}

export async function createResource(options: CreateResourceOptions): Promise<CreateResourceResult> {
  const { type, path, content, traceId, requireConfirmation, showOutput } = options;

  outputChannel.appendLine('[' + traceId + '] 创建' + (type === 'file' ? '文件' : '目录') + ': ' + path);
  if (showOutput) {
    outputChannel.show(true);
  }

  if (type === 'directory') {
    if (requireConfirmation) {
      const confirm = await vscode.window.showInformationMessage('将创建目录 ' + path, { modal: true }, '执行');
      if (confirm !== '执行') {
        throw new Error('用户取消目录创建');
      }
    }

    // 获取工作区根目录
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    
    await localService.applyDiff({
      changes: [
        { op: 'mkdirs', path }
      ],
      atomic: true,
      createSnapshot: true,
      traceId,
      workspaceRoot: workspaceRoot
    });

    return {
      label: '创建目录: ' + path,
      message: '目录 ' + path + ' 创建成功'
    };
  }

  const change = {
    op: 'create' as const,
    path,
    content: content ?? ''
  };

  const previewRequest: PreviewDiffRequest = {
    changes: [change],
    traceId
  };

  const previewResponse = await localService.previewDiff(previewRequest);

  if (previewResponse.conflicts.length > 0) {
    previewResponse.conflicts.forEach(conflict => outputChannel.appendLine('[' + traceId + '] 冲突: ' + conflict));
    throw new Error('存在冲突: ' + previewResponse.conflicts.join('; '));
  }

  if (previewResponse.preview.length > 0) {
    previewResponse.preview.forEach(item => {
      outputChannel.appendLine('--- 预览 ' + item.path + ' ---');
      outputChannel.appendLine(item.diff);
    });
  }

  if (requireConfirmation) {
    const confirm = await vscode.window.showInformationMessage('预览完成，是否创建文件 ' + path + '?', { modal: true }, '执行');
    if (confirm !== '执行') {
      throw new Error('用户取消文件创建');
    }
  }

  // 获取工作区根目录
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  
  const applyRequest: ApplyDiffRequest = {
    changes: [change],
    atomic: true,
    createSnapshot: true,
    traceId,
    workspaceRoot: workspaceRoot
  };

  const applyResponse = await localService.applyDiff(applyRequest);

  if (applyResponse.conflicts.length > 0) {
    applyResponse.conflicts.forEach(conflict => outputChannel.appendLine('[' + traceId + '] 冲突: ' + conflict));
    throw new Error('存在冲突: ' + applyResponse.conflicts.join('; '));
  }

  return {
    label: '创建文件: ' + path,
    message: '文件 ' + path + ' 创建成功'
  };
}
