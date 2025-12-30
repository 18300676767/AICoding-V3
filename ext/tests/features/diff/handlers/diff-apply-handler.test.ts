/**
 * Diff 应用处理器单元测试
 */

import { DiffApplyHandler } from '../../../../src/features/diff/handlers/diff-apply-handler';
import { DiffChange } from '../../../../src/features/diff/services/diff-preview-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { DiffApplyService } from '../../../../src/features/diff/services/diff-apply-service';
import * as vscode from 'vscode';

describe('DiffApplyHandler', () => {
  let handler: DiffApplyHandler;
  let mockContext: ModuleContext;
  let mockApplyService: jest.Mocked<DiffApplyService>;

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

    // Mock Apply Service
    mockApplyService = {
      applyDiff: jest.fn(),
      validateApplyResult: jest.fn(),
    } as any;

    injector.register('diff-apply-service', mockApplyService);

    handler = new DiffApplyHandler(mockContext);
  });

  describe('handle', () => {
    it('应该能够处理 Diff 应用', async () => {
      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      const applyResult = {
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

      mockApplyService.applyDiff.mockResolvedValue(applyResult);
      mockApplyService.validateApplyResult.mockReturnValue({
        success: true,
        errors: [],
        warnings: [],
      });

      mockContext.eventBus.emit('diff:handler:apply', {
        changes,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(mockApplyService.applyDiff).toHaveBeenCalled();
    });

    it('应该在应用失败时显示错误', async () => {
      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      const applyResult = {
        traceId: 'trace-1',
        applied: [],
        conflicts: ['/path/to/file.ts'],
        warnings: [],
      };

      mockApplyService.applyDiff.mockResolvedValue(applyResult);
      mockApplyService.validateApplyResult.mockReturnValue({
        success: false,
        errors: ['存在冲突'],
        warnings: [],
      });

      const showErrorSpy = jest.spyOn(mockContext.vscode.window, 'showErrorMessage');

      mockContext.eventBus.emit('diff:handler:apply', {
        changes,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(showErrorSpy).toHaveBeenCalled();
    });

    it('应该在应用成功时显示信息', async () => {
      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      const applyResult = {
        traceId: 'trace-1',
        applied: [
          {
            path: '/path/to/file.ts',
            status: 'modified',
          },
        ],
        snapshotId: 'snapshot-1',
        conflicts: [],
        warnings: [],
      };

      mockApplyService.applyDiff.mockResolvedValue(applyResult);
      mockApplyService.validateApplyResult.mockReturnValue({
        success: true,
        errors: [],
        warnings: [],
      });

      const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');

      mockContext.eventBus.emit('diff:handler:apply', {
        changes,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(showInfoSpy).toHaveBeenCalled();
    });

    it('应该发送应用结果事件', async () => {
      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      const applyResult = {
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

      mockApplyService.applyDiff.mockResolvedValue(applyResult);
      mockApplyService.validateApplyResult.mockReturnValue({
        success: true,
        errors: [],
        warnings: [],
      });

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      mockContext.eventBus.emit('diff:handler:apply', {
        changes,
        chatSectionId: 'chat-1',
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(eventSpy).toHaveBeenCalledWith('diff:apply:result', expect.objectContaining({
        result: applyResult,
        chatSectionId: 'chat-1',
      }));
    });

    it('应该刷新文件资源管理器', async () => {
      const changes: DiffChange[] = [
        {
          op: 'modify',
          path: '/path/to/file.ts',
          content: 'new content',
        },
      ];

      const applyResult = {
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

      mockApplyService.applyDiff.mockResolvedValue(applyResult);
      mockApplyService.validateApplyResult.mockReturnValue({
        success: true,
        errors: [],
        warnings: [],
      });

      const executeCommandSpy = jest.spyOn(mockContext.vscode.commands, 'executeCommand');

      mockContext.eventBus.emit('diff:handler:apply', {
        changes,
      });

      // 等待异步处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(executeCommandSpy).toHaveBeenCalledWith(
        'workbench.files.action.refreshFilesExplorer'
      );
    });
  });
});

