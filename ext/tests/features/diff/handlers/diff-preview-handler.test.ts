/**
 * Diff 预览处理器单元测试
 */

import { DiffPreviewHandler } from '../../../../src/features/diff/handlers/diff-preview-handler';
import { DiffChange } from '../../../../src/features/diff/services/diff-preview-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { DiffPreviewService } from '../../../../src/features/diff/services/diff-preview-service';
import * as vscode from 'vscode';

describe('DiffPreviewHandler', () => {
  let handler: DiffPreviewHandler;
  let mockContext: ModuleContext;
  let mockPreviewService: jest.Mocked<DiffPreviewService>;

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
      } as any,
    };

    injector.setContext(mockContext);

    // Mock Preview Service
    mockPreviewService = {
      validateChanges: jest.fn(),
      previewDiff: jest.fn(),
    } as any;

    injector.register('diff-preview-service', mockPreviewService);

    handler = new DiffPreviewHandler(mockContext);
  });

  describe('handle', () => {
    it('应该能够处理 Diff 预览', async () => {
      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      mockPreviewService.validateChanges.mockReturnValue({ valid: true, errors: [] });
      mockPreviewService.previewDiff.mockResolvedValue({
        traceId: 'trace-1',
        preview: [
          {
            path: '/path/to/file.ts',
            status: 'modified',
            diff: 'diff content',
          },
        ],
        conflicts: [],
      });

      mockContext.eventBus.emit('diff:handler:preview', {
        changes,
        diffMode: 'git',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(mockPreviewService.previewDiff).toHaveBeenCalledWith(changes, 'git');
    });

    it('应该在验证失败时显示错误', async () => {
      const changes: DiffChange[] = [];

      mockPreviewService.validateChanges.mockReturnValue({
        valid: false,
        errors: ['变更列表不能为空'],
      });

      const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');

      mockContext.eventBus.emit('diff:handler:preview', {
        changes,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(showErrorSpy).toHaveBeenCalled();
    });

    it('应该在发现冲突时显示警告', async () => {
      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      mockPreviewService.validateChanges.mockReturnValue({ valid: true, errors: [] });
      mockPreviewService.previewDiff.mockResolvedValue({
        traceId: 'trace-1',
        preview: [],
        conflicts: ['/path/to/file.ts'],
      });

      const showWarningSpy = jest.spyOn(mockContext.vscode.window, 'showWarningMessage');

      mockContext.eventBus.emit('diff:handler:preview', {
        changes,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(showWarningSpy).toHaveBeenCalled();
    });

    it('应该发送预览结果事件', async () => {
      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      const previewResult = {
        traceId: 'trace-1',
        preview: [
          {
            path: '/path/to/file.ts',
            status: 'modified',
            diff: 'diff content',
          },
        ],
        conflicts: [],
      };

      mockPreviewService.validateChanges.mockReturnValue({ valid: true, errors: [] });
      mockPreviewService.previewDiff.mockResolvedValue(previewResult);

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      mockContext.eventBus.emit('diff:handler:preview', {
        changes,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(eventSpy).toHaveBeenCalledWith('diff:preview:result', previewResult);
    });

    it('应该在预览失败时显示错误', async () => {
      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      mockPreviewService.validateChanges.mockReturnValue({ valid: true, errors: [] });
      mockPreviewService.previewDiff.mockRejectedValue(new Error('Preview failed'));

      const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');

      mockContext.eventBus.emit('diff:handler:preview', {
        changes,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(showErrorSpy).toHaveBeenCalled();
    });
  });
});

