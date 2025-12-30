/**
 * Diff 预览服务
 * 
 * 处理 Diff 预览逻辑
 */

import { ModuleContext } from '../../../core/types';
import { LocalServiceClient } from '../../../communication/local-service/client';
import * as vscode from 'vscode';

/**
 * Diff 变更项
 */
export interface DiffChange {
  op: 'create' | 'modify' | 'delete' | 'mkdirs';
  path: string;
  content?: string;
  patch?: string;
}

/**
 * Diff 预览结果
 */
export interface DiffPreviewResult {
  traceId: string;
  preview: Array<{
    path: string;
    status: 'new' | 'modified' | 'deleted';
    diff: string;
  }>;
  conflicts: string[];
}

/**
 * Diff 预览服务类
 */
export class DiffPreviewService {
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
      console.warn('[DiffPreviewService] Local Service client not available');
    }
  }

  /**
   * 预览 Diff
   * @param changes 变更列表
   * @param diffMode Diff 模式（git 或 text）
   * @returns 预览结果
   */
  async previewDiff(
    changes: DiffChange[],
    diffMode: 'git' | 'text' = 'git'
  ): Promise<DiffPreviewResult> {
    if (!this.localServiceClient) {
      throw new Error('Local Service client not available');
    }

    // 调用 Local Service 预览 Diff
    const result = await this.localServiceClient.previewDiff(changes);

    // 转换结果格式
    return {
      traceId: result.traceId || this.generateTraceId(),
      preview: result.preview || [],
      conflicts: result.conflicts || [],
    };
  }

  /**
   * 验证变更列表
   * @param changes 变更列表
   * @returns 验证结果
   */
  validateChanges(changes: DiffChange[]): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!Array.isArray(changes) || changes.length === 0) {
      errors.push('变更列表不能为空');
      return { valid: false, errors };
    }

    for (const change of changes) {
      if (!change.op) {
        errors.push('变更操作类型不能为空');
      } else if (!['create', 'modify', 'delete', 'mkdirs'].includes(change.op)) {
        errors.push(`无效的变更操作类型: ${change.op}`);
      }

      if (!change.path) {
        errors.push('变更路径不能为空');
      }

      if (change.op === 'create' || change.op === 'modify') {
        if (!change.content && !change.patch) {
          errors.push(`变更操作 ${change.op} 需要提供 content 或 patch`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * 生成追踪 ID
   * @returns 追踪 ID
   */
  private generateTraceId(): string {
    return `diff-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

