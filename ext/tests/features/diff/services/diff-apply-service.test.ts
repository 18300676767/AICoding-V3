/**
 * Diff 应用服务单元测试
 */

import { DiffApplyService, DiffApplyResult, DiffApplyOptions } from '../../../../src/features/diff/services/diff-apply-service';
import { DiffChange } from '../../../../src/features/diff/services/diff-preview-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { LocalServiceClient } from '../../../../src/communication/local-service/client';
import * as vscode from 'vscode';

describe('DiffApplyService', () => {
  let service: DiffApplyService;
  let mockContext: ModuleContext;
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
      applyDiff: jest.fn(),
    } as any;

    injector.register('local-service-client', mockLocalServiceClient);

    service = new DiffApplyService(mockContext);
  });

  describe('applyDiff', () => {
    it('应该能够应用 Diff', async () => {
      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      mockLocalServiceClient.applyDiff.mockResolvedValue({
        traceId: 'trace-1',
        applied: [
          {
            path: '/path/to/file.ts',
            status: 'modified',
            fullPath: '/workspace/path/to/file.ts',
          },
        ],
        snapshotId: 'snapshot-1',
        conflicts: [],
        warnings: [],
      });

      const result = await service.applyDiff(changes);

      expect(result.traceId).toBe('trace-1');
      expect(result.applied).toHaveLength(1);
      expect(result.snapshotId).toBe('snapshot-1');
    });

    it('应该使用工作区根目录', async () => {
      const changes: DiffChange[] = [
        {
          op: 'create',
          path: '/path/to/new-file.ts',
          content: 'content',
        },
      ];

      mockLocalServiceClient.applyDiff.mockResolvedValue({
        traceId: 'trace-1',
        applied: [],
        conflicts: [],
        warnings: [],
      });

      await service.applyDiff(changes, {
        workspaceRoot: '/custom/workspace',
      });

      expect(mockLocalServiceClient.applyDiff).toHaveBeenCalled();
    });

    it('应该在 Local Service 不可用时抛出错误', async () => {
      const newInjector = new DependencyInjector();
      newInjector.setContext(mockContext);
      // 不注册 Local Service Client

      const newContext = {
        ...mockContext,
        injector: newInjector,
      };

      const newService = new DiffApplyService(newContext);

      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      await expect(
        newService.applyDiff(changes)
      ).rejects.toThrow('Local Service client not available');
    });
  });

  describe('validateApplyResult', () => {
    it('应该验证成功的应用结果', () => {
      const result: DiffApplyResult = {
        traceId: 'trace-1',
        applied: [
          {
            path: '/path/to/file.ts',
            status: 'modified',
          },
        ],
        conflicts: [],
        warnings: [],
      };

      const validation = service.validateApplyResult(result);

      expect(validation.success).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it('应该检测冲突', () => {
      const result: DiffApplyResult = {
        traceId: 'trace-1',
        applied: [],
        conflicts: ['/path/to/file.ts'],
        warnings: [],
      };

      const validation = service.validateApplyResult(result);

      expect(validation.success).toBe(false);
      expect(validation.errors.length).toBeGreaterThan(0);
    });

    it('应该检测警告', () => {
      const result: DiffApplyResult = {
        traceId: 'trace-1',
        applied: [],
        conflicts: [],
        warnings: ['Warning message'],
      };

      const validation = service.validateApplyResult(result);

      expect(validation.warnings).toContain('Warning message');
    });

    it('应该在没有任何应用时发出警告', () => {
      const result: DiffApplyResult = {
        traceId: 'trace-1',
        applied: [],
        conflicts: [],
        warnings: [],
      };

      const validation = service.validateApplyResult(result);

      expect(validation.warnings.length).toBeGreaterThan(0);
    });
  });
});

