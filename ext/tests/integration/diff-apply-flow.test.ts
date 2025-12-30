/**
 * Diff 应用流程集成测试
 * 
 * 测试从 Diff 预览到应用完成的完整流程
 */

import { DiffManager } from '../../src/features/diff/diff-manager';
import { DiffPreviewService } from '../../src/features/diff/services/diff-preview-service';
import { DiffApplyService } from '../../src/features/diff/services/diff-apply-service';
import { DiffPreviewHandler } from '../../src/features/diff/handlers/diff-preview-handler';
import { DiffApplyHandler } from '../../src/features/diff/handlers/diff-apply-handler';
import { ModuleContext } from '../../src/core/types';
import { EventBus } from '../../src/core/event-bus';
import { DependencyInjector } from '../../src/core/dependency-injector';
import { ModuleRegistry } from '../../src/core/module-registry';
import { LocalServiceClient } from '../../src/communication/local-service/client';
import { DiffChange } from '../../src/features/diff/services/diff-preview-service';
import * as vscode from 'vscode';

describe('Diff Apply Flow Integration', () => {
  let mockContext: ModuleContext;
  let diffManager: DiffManager;
  let mockLocalServiceClient: jest.Mocked<LocalServiceClient>;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

    mockContext = {
      eventBus,
      injector,
      registry,
      vscode: {
        ...vscode,
        window: {
          showErrorMessage: jest.fn(),
          showWarningMessage: jest.fn(),
          showInformationMessage: jest.fn(),
        } as any,
        commands: {
          executeCommand: jest.fn(),
        } as any,
        workspace: {
          workspaceFolders: [{
            uri: { fsPath: '/workspace' },
          }] as any,
        } as any,
      } as any,
    };

    injector.setContext(mockContext);

    // Mock Local Service Client
    mockLocalServiceClient = {
      previewDiff: jest.fn(),
      applyDiff: jest.fn(),
    } as any;

    injector.register('local-service-client', mockLocalServiceClient);

    // 初始化 Diff 管理器
    diffManager = new DiffManager();
  });

  describe('完整 Diff 应用流程', () => {
    it('应该完成从预览到应用的完整流程', async () => {
      await diffManager.init(mockContext);

      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/workspace/test.ts',
          content: 'new content',
        },
      ];

      // 步骤 1: 预览 Diff
      mockLocalServiceClient.previewDiff.mockResolvedValue({
        traceId: 'trace-1',
        preview: [
          {
            path: '/workspace/test.ts',
            status: 'modified',
            diff: 'diff content',
          },
        ],
        conflicts: [],
      });

      const previewEvents: any[] = [];
      mockContext.eventBus.on('diff:preview:result', (data) => previewEvents.push(data));

      mockContext.eventBus.emit('diff:preview', {
        changes,
        diffMode: 'git',
      });

      await new Promise(resolve => setTimeout(resolve, 100));

      expect(previewEvents.length).toBeGreaterThan(0);
      expect(mockLocalServiceClient.previewDiff).toHaveBeenCalled();

      // 步骤 2: 应用 Diff
      mockLocalServiceClient.applyDiff.mockResolvedValue({
        traceId: 'trace-1',
        applied: [
          {
            path: '/workspace/test.ts',
            status: 'modified',
            fullPath: '/workspace/test.ts',
          },
        ],
        snapshotId: 'snapshot-1',
        conflicts: [],
        warnings: [],
      });

      const applyEvents: any[] = [];
      mockContext.eventBus.on('diff:apply:result', (data) => applyEvents.push(data));

      mockContext.eventBus.emit('diff:apply', {
        changes,
        chatSectionId: 'chat-1',
      });

      await new Promise(resolve => setTimeout(resolve, 100));

      expect(applyEvents.length).toBeGreaterThan(0);
      expect(mockLocalServiceClient.applyDiff).toHaveBeenCalled();
    });

    it('应该处理 Diff 预览冲突', async () => {
      await diffManager.init(mockContext);

      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/workspace/test.ts',
          content: 'conflicting content',
        },
      ];

      mockLocalServiceClient.previewDiff.mockResolvedValue({
        traceId: 'trace-1',
        preview: [],
        conflicts: ['/workspace/test.ts'],
      });

      const conflictEvents: any[] = [];
      mockContext.eventBus.on('diff:preview:result', (data) => {
        if (data.conflicts && data.conflicts.length > 0) {
          conflictEvents.push(data);
        }
      });

      mockContext.eventBus.emit('diff:preview', {
        changes,
      });

      await new Promise(resolve => setTimeout(resolve, 100));

      expect(conflictEvents.length).toBeGreaterThan(0);
    });

    it('应该处理 Diff 应用错误', async () => {
      await diffManager.init(mockContext);

      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/workspace/test.ts',
          content: 'new content',
        },
      ];

      mockLocalServiceClient.applyDiff.mockResolvedValue({
        traceId: 'trace-1',
        applied: [],
        conflicts: ['/workspace/test.ts'],
        warnings: [],
      });

      const errorEvents: any[] = [];
      mockContext.eventBus.on('diff:apply:error', (data) => errorEvents.push(data));

      mockContext.eventBus.emit('diff:apply', {
        changes,
      });

      await new Promise(resolve => setTimeout(resolve, 100));

      expect(errorEvents.length).toBeGreaterThan(0);
    });

    it('应该处理多个文件的 Diff 应用', async () => {
      await diffManager.init(mockContext);

      const changes: DiffChange[] = [
        {
          op: 'create',
          path: '/workspace/new-file1.ts',
          content: 'content1',
        },
        {
          op: 'modify',
          path: '/workspace/existing-file.ts',
          content: 'modified content',
        },
        {
          op: 'delete',
          path: '/workspace/old-file.ts',
        },
      ];

      mockLocalServiceClient.applyDiff.mockResolvedValue({
        traceId: 'trace-1',
        applied: [
          {
            path: '/workspace/new-file1.ts',
            status: 'created',
          },
          {
            path: '/workspace/existing-file.ts',
            status: 'modified',
          },
          {
            path: '/workspace/old-file.ts',
            status: 'deleted',
          },
        ],
        conflicts: [],
        warnings: [],
      });

      const applyEvents: any[] = [];
      mockContext.eventBus.on('diff:apply:result', (data) => applyEvents.push(data));

      mockContext.eventBus.emit('diff:apply', {
        changes,
      });

      await new Promise(resolve => setTimeout(resolve, 100));

      expect(applyEvents.length).toBeGreaterThan(0);
      const result = applyEvents[0].result;
      expect(result.applied.length).toBe(3);
    });
  });

  describe('Diff 验证流程', () => {
    it('应该验证变更列表', async () => {
      await diffManager.init(mockContext);

      const previewService = diffManager.getPreviewService();
      const invalidChanges: any[] = [
        {
          // 缺少 op
          path: '/workspace/test.ts',
        },
      ];

      const validation = previewService!.validateChanges(invalidChanges);
      expect(validation.valid).toBe(false);
      expect(validation.errors.length).toBeGreaterThan(0);
    });

    it('应该验证应用结果', async () => {
      await diffManager.init(mockContext);

      const applyService = diffManager.getApplyService();
      const result = {
        traceId: 'trace-1',
        applied: [],
        conflicts: ['/workspace/test.ts'],
        warnings: [],
      };

      const validation = applyService!.validateApplyResult(result);
      expect(validation.success).toBe(false);
      expect(validation.errors.length).toBeGreaterThan(0);
    });
  });

  describe('Diff 事件流', () => {
    it('应该正确触发 Diff 事件序列', async () => {
      await diffManager.init(mockContext);

      const events: any[] = [];
      mockContext.eventBus.on('diff:preview:result', (data) => events.push({ type: 'preview:result', data }));
      mockContext.eventBus.on('diff:apply:result', (data) => events.push({ type: 'apply:result', data }));

      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/workspace/test.ts',
          content: 'new content',
        },
      ];

      // 预览
      mockLocalServiceClient.previewDiff.mockResolvedValue({
        traceId: 'trace-1',
        preview: [],
        conflicts: [],
      });

      mockContext.eventBus.emit('diff:preview', { changes });
      await new Promise(resolve => setTimeout(resolve, 100));

      // 应用
      mockLocalServiceClient.applyDiff.mockResolvedValue({
        traceId: 'trace-1',
        applied: [],
        conflicts: [],
        warnings: [],
      });

      mockContext.eventBus.emit('diff:apply', { changes });
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(events.length).toBeGreaterThanOrEqual(2);
    });
  });
});

