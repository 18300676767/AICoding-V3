/**
 * Diff 应用服务
 * 
 * 处理 Diff 应用逻辑
 */

import { ModuleContext } from '../../../core/types';
import { LocalServiceClient } from '../../../communication/local-service/client';
import { DiffChange } from './diff-preview-service';
import * as vscode from 'vscode';

/**
 * Diff 应用结果
 */
export interface DiffApplyResult {
  traceId: string;
  applied: Array<{
    path: string;
    status: 'created' | 'modified' | 'deleted';
    fullPath?: string;
  }>;
  snapshotId?: string;
  conflicts: string[];
  warnings: string[];
}

/**
 * Diff 应用选项
 */
export interface DiffApplyOptions {
  atomic?: boolean;
  createSnapshot?: boolean;
  workspaceRoot?: string;
}

/**
 * Diff 应用服务类
 */
export class DiffApplyService {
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
      console.warn('[DiffApplyService] Local Service client not available');
    }
  }

  /**
   * 应用 Diff
   * @param changes 变更列表
   * @param options 应用选项
   * @returns 应用结果
   */
  async applyDiff(
    changes: DiffChange[],
    options: DiffApplyOptions = {}
  ): Promise<DiffApplyResult> {
    if (!this.localServiceClient) {
      throw new Error('Local Service client not available');
    }

    // 获取工作区根目录
    const workspaceRoot =
      options.workspaceRoot ||
      this.vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

    // 调用 Local Service 应用 Diff
    const result = await this.localServiceClient.applyDiff(changes);

    // 转换结果格式
    return {
      traceId: result.traceId || this.generateTraceId(),
      applied: result.applied || [],
      snapshotId: result.snapshotId,
      conflicts: result.conflicts || [],
      warnings: result.warnings || [],
    };
  }

  /**
   * 验证应用结果
   * @param result 应用结果
   * @returns 验证结果
   */
  validateApplyResult(result: DiffApplyResult): {
    success: boolean;
    errors: string[];
    warnings: string[];
  } {
    const errors: string[] = [];
    const warnings: string[] = [];

    // 检查冲突
    if (result.conflicts.length > 0) {
      errors.push(`存在 ${result.conflicts.length} 个冲突`);
      errors.push(...result.conflicts);
    }

    // 检查警告
    if (result.warnings.length > 0) {
      warnings.push(...result.warnings);
    }

    // 检查是否有应用的文件
    if (result.applied.length === 0 && result.conflicts.length === 0) {
      warnings.push('没有文件被应用，可能所有操作都失败了');
    }

    return {
      success: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * 生成追踪 ID
   * @returns 追踪 ID
   */
  private generateTraceId(): string {
    return `apply-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

