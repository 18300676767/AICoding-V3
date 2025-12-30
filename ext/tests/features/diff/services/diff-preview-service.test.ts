/**
 * Diff 预览服务单元测试
 */

import { DiffPreviewService } from '../../../../src/features/diff/services/diff-preview-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { FileOperationService } from '../../../../src/features/file/services/file-operation-service';
import * as vscode from 'vscode';

describe('DiffPreviewService', () => {
  let service: DiffPreviewService;
  let mockContext: ModuleContext;
  let mockFileOperationService: jest.Mocked<FileOperationService>;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

    mockContext = {
      eventBus,
      injector,
      registry,
      vscode: vscode,
    };

    injector.setContext(mockContext);

    // Mock File Operation Service
    mockFileOperationService = {
      readFile: jest.fn().mockResolvedValue('original content'),
    } as any;

    injector.register('file-operation-service', mockFileOperationService);

    service = new DiffPreviewService(mockContext);
  });

  describe('generatePreview', () => {
    it('应该能够生成 Diff 预览', async () => {
      const preview = await service.generatePreview('/path/to/file.ts', 'new content');

      expect(preview).toBeDefined();
      expect(preview.originalContent).toBe('original content');
      expect(preview.newContent).toBe('new content');
    });

    it('应该读取原始文件内容', async () => {
      await service.generatePreview('/path/to/file.ts', 'new content');

      expect(mockFileOperationService.readFile).toHaveBeenCalledWith('/path/to/file.ts');
    });

    it('应该计算差异', async () => {
      const preview = await service.generatePreview('/path/to/file.ts', 'new content');

      expect(preview.diff).toBeDefined();
      expect(preview.hasChanges).toBeDefined();
    });

    it('应该在文件不存在时使用空内容', async () => {
      mockFileOperationService.readFile.mockRejectedValue(new Error('File not found'));

      const preview = await service.generatePreview('/path/to/new-file.ts', 'new content');

      expect(preview.originalContent).toBe('');
      expect(preview.newContent).toBe('new content');
    });

    it('应该发送预览生成事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.generatePreview('/path/to/file.ts', 'new content');

      expect(eventSpy).toHaveBeenCalledWith('diff:preview:generated', expect.objectContaining({
        filePath: '/path/to/file.ts',
      }));
    });
  });

  describe('formatDiff', () => {
    it('应该能够格式化 Diff', () => {
      const diff = service.formatDiff('original', 'new');

      expect(diff).toBeDefined();
      expect(typeof diff).toBe('string');
    });

    it('应该包含添加的行', () => {
      const diff = service.formatDiff('line1\nline2', 'line1\nline2\nline3');

      expect(diff).toContain('line3');
    });

    it('应该包含删除的行', () => {
      const diff = service.formatDiff('line1\nline2\nline3', 'line1\nline2');

      expect(diff).toContain('line3');
    });
  });
});

