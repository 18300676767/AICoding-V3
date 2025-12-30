/**
 * File 保存处理器单元测试
 */

import { FileSaveHandler } from '../../../../src/features/file/handlers/file-save-handler';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { FileOperationService } from '../../../../src/features/file/services/file-operation-service';
import * as vscode from 'vscode';

describe('FileSaveHandler', () => {
  let handler: FileSaveHandler;
  let mockContext: ModuleContext;
  let mockOperationService: jest.Mocked<FileOperationService>;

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
    mockOperationService = {
      writeFile: jest.fn().mockResolvedValue(undefined),
      createFile: jest.fn().mockResolvedValue(undefined),
    } as any;

    injector.register('file-operation-service', mockOperationService);

    handler = new FileSaveHandler(mockContext);
  });

  describe('handle', () => {
    it('应该能够保存文件', async () => {
      await handler.handle({
        path: '/path/to/file.ts',
        content: 'file content',
      });

      expect(mockOperationService.writeFile).toHaveBeenCalledWith(
        '/path/to/file.ts',
        'file content'
      );
    });

    it('应该发送文件保存事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler.handle({
        path: '/path/to/file.ts',
        content: 'file content',
      });

      expect(eventSpy).toHaveBeenCalledWith('file:saved', expect.objectContaining({
        path: '/path/to/file.ts',
      }));
    });

    it('应该在文件不存在时创建文件', async () => {
      mockOperationService.writeFile.mockRejectedValue(new Error('File not found'));

      await handler.handle({
        path: '/path/to/new-file.ts',
        content: 'file content',
        createIfNotExists: true,
      });

      expect(mockOperationService.createFile).toHaveBeenCalledWith(
        '/path/to/new-file.ts',
        'file content'
      );
    });

    it('应该在保存失败时发送错误事件', async () => {
      mockOperationService.writeFile.mockRejectedValue(new Error('Save failed'));

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler.handle({
        path: '/path/to/file.ts',
        content: 'file content',
      });

      expect(eventSpy).toHaveBeenCalledWith('file:save:error', expect.objectContaining({
        path: '/path/to/file.ts',
      }));
    });
  });
});

