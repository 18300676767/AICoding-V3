/**
 * File 操作服务单元测试
 */

import { FileOperationService } from '../../../../src/features/file/services/file-operation-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { LocalServiceClient } from '../../../../src/communication/local-service/client';
import * as vscode from 'vscode';

describe('FileOperationService', () => {
  let service: FileOperationService;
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
          fs: {
            readFile: jest.fn(),
            writeFile: jest.fn(),
            createDirectory: jest.fn(),
            delete: jest.fn(),
          } as any,
          workspaceFolders: [{
            uri: { fsPath: '/workspace' },
          }] as any,
        } as any,
      } as any,
    };

    injector.setContext(mockContext);

    // Mock Local Service Client
    mockLocalServiceClient = {
      readFile: jest.fn(),
      writeFile: jest.fn(),
    } as any;

    injector.register('local-service-client', mockLocalServiceClient);

    service = new FileOperationService(mockContext);
  });

  describe('readFile', () => {
    it('应该能够读取文件', async () => {
      const mockUri = vscode.Uri.file('/path/to/file.ts');
      (mockContext.vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(
        Buffer.from('file content')
      );

      const content = await service.readFile('/path/to/file.ts');

      expect(content).toBe('file content');
      expect(mockContext.vscode.workspace.fs.readFile).toHaveBeenCalledWith(mockUri);
    });

    it('应该在文件不存在时抛出错误', async () => {
      (mockContext.vscode.workspace.fs.readFile as jest.Mock).mockRejectedValue(
        new Error('File not found')
      );

      await expect(
        service.readFile('/path/to/non-existent.ts')
      ).rejects.toThrow('File not found');
    });
  });

  describe('writeFile', () => {
    it('应该能够写入文件', async () => {
      const mockUri = vscode.Uri.file('/path/to/file.ts');
      (mockContext.vscode.workspace.fs.writeFile as jest.Mock).mockResolvedValue(undefined);

      await service.writeFile('/path/to/file.ts', 'file content');

      expect(mockContext.vscode.workspace.fs.writeFile).toHaveBeenCalledWith(
        mockUri,
        Buffer.from('file content', 'utf-8')
      );
    });

    it('应该发送文件写入事件', async () => {
      (mockContext.vscode.workspace.fs.writeFile as jest.Mock).mockResolvedValue(undefined);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.writeFile('/path/to/file.ts', 'file content');

      expect(eventSpy).toHaveBeenCalledWith('file:written', expect.objectContaining({
        path: '/path/to/file.ts',
      }));
    });
  });

  describe('createFile', () => {
    it('应该能够创建文件', async () => {
      const mockUri = vscode.Uri.file('/path/to/new-file.ts');
      (mockContext.vscode.workspace.fs.writeFile as jest.Mock).mockResolvedValue(undefined);

      await service.createFile('/path/to/new-file.ts', 'file content');

      expect(mockContext.vscode.workspace.fs.writeFile).toHaveBeenCalledWith(
        mockUri,
        Buffer.from('file content', 'utf-8')
      );
    });

    it('应该发送文件创建事件', async () => {
      (mockContext.vscode.workspace.fs.writeFile as jest.Mock).mockResolvedValue(undefined);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.createFile('/path/to/new-file.ts', 'file content');

      expect(eventSpy).toHaveBeenCalledWith('file:created', expect.objectContaining({
        path: '/path/to/new-file.ts',
      }));
    });
  });

  describe('deleteFile', () => {
    it('应该能够删除文件', async () => {
      const mockUri = vscode.Uri.file('/path/to/file.ts');
      (mockContext.vscode.workspace.fs.delete as jest.Mock).mockResolvedValue(undefined);

      await service.deleteFile('/path/to/file.ts');

      expect(mockContext.vscode.workspace.fs.delete).toHaveBeenCalledWith(mockUri);
    });

    it('应该发送文件删除事件', async () => {
      (mockContext.vscode.workspace.fs.delete as jest.Mock).mockResolvedValue(undefined);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.deleteFile('/path/to/file.ts');

      expect(eventSpy).toHaveBeenCalledWith('file:deleted', expect.objectContaining({
        path: '/path/to/file.ts',
      }));
    });
  });

  describe('exists', () => {
    it('应该检查文件是否存在', async () => {
      const mockUri = vscode.Uri.file('/path/to/file.ts');
      (mockContext.vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(
        Buffer.from('content')
      );

      const exists = await service.exists('/path/to/file.ts');

      expect(exists).toBe(true);
    });

    it('应该在文件不存在时返回 false', async () => {
      (mockContext.vscode.workspace.fs.readFile as jest.Mock).mockRejectedValue(
        new Error('File not found')
      );

      const exists = await service.exists('/path/to/non-existent.ts');

      expect(exists).toBe(false);
    });
  });
});

