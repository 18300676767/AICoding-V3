/**
 * File 打开处理器单元测试
 */

import { FileOpenHandler } from '../../../../src/features/file/handlers/file-open-handler';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('FileOpenHandler', () => {
  let handler: FileOpenHandler;
  let mockContext: ModuleContext;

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
          showTextDocument: jest.fn().mockResolvedValue({}),
        } as any,
        Uri: {
          file: jest.fn((path: string) => ({ fsPath: path })),
        } as any,
      } as any,
    };

    injector.setContext(mockContext);
    handler = new FileOpenHandler(mockContext);
  });

  describe('handle', () => {
    it('应该能够打开文件', async () => {
      const showTextDocumentSpy = jest.spyOn(mockContext.vscode.window, 'showTextDocument');

      await handler.handle({
        path: '/path/to/file.ts',
      });

      expect(showTextDocumentSpy).toHaveBeenCalled();
    });

    it('应该发送文件打开事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler.handle({
        path: '/path/to/file.ts',
      });

      expect(eventSpy).toHaveBeenCalledWith('file:opened', expect.objectContaining({
        path: '/path/to/file.ts',
      }));
    });

    it('应该在打开失败时发送错误事件', async () => {
      (mockContext.vscode.window.showTextDocument as jest.Mock).mockRejectedValue(
        new Error('Failed to open file')
      );

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler.handle({
        path: '/path/to/file.ts',
      });

      expect(eventSpy).toHaveBeenCalledWith('file:open:error', expect.objectContaining({
        path: '/path/to/file.ts',
      }));
    });

    it('应该支持指定行号', async () => {
      const showTextDocumentSpy = jest.spyOn(mockContext.vscode.window, 'showTextDocument');

      await handler.handle({
        path: '/path/to/file.ts',
        line: 10,
      });

      expect(showTextDocumentSpy).toHaveBeenCalled();
    });

    it('应该支持指定列号', async () => {
      const showTextDocumentSpy = jest.spyOn(mockContext.vscode.window, 'showTextDocument');

      await handler.handle({
        path: '/path/to/file.ts',
        line: 10,
        column: 5,
      });

      expect(showTextDocumentSpy).toHaveBeenCalled();
    });
  });
});

