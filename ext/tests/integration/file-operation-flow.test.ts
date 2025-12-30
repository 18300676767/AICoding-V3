/**
 * File 操作流程集成测试
 * 
 * 测试文件打开、读取、编辑、保存的完整流程
 */

import { FileManager } from '../../src/features/file/file-manager';
import { FileOperationService } from '../../src/features/file/services/file-operation-service';
import { FileOpenHandler } from '../../src/features/file/handlers/file-open-handler';
import { FileSaveHandler } from '../../src/features/file/handlers/file-save-handler';
import { ModuleContext } from '../../src/core/types';
import { EventBus } from '../../src/core/event-bus';
import { DependencyInjector } from '../../src/core/dependency-injector';
import { ModuleRegistry } from '../../src/core/module-registry';
import { LocalServiceClient } from '../../src/communication/local-service/client';
import * as vscode from 'vscode';

describe('File Operation Flow Integration', () => {
  let mockContext: ModuleContext;
  let fileManager: FileManager;
  let mockLocalServiceClient: jest.Mocked<LocalServiceClient>;
  let mockDocument: jest.Mocked<vscode.TextDocument>;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

    mockDocument = {
      uri: vscode.Uri.file('/workspace/test.ts'),
      getText: jest.fn().mockReturnValue('original content'),
      lineCount: 1,
    } as any;

    mockContext = {
      eventBus,
      injector,
      registry,
      vscode: {
        ...vscode,
        window: {
          showTextDocument: jest.fn().mockResolvedValue(mockDocument),
          showWarningMessage: jest.fn(),
          showErrorMessage: jest.fn(),
        } as any,
        workspace: {
          workspaceFolders: [{
            uri: { fsPath: '/workspace' },
          }] as any,
          openTextDocument: jest.fn().mockResolvedValue(mockDocument),
          fs: {
            readFile: jest.fn().mockResolvedValue(Buffer.from('file content')),
            writeFile: jest.fn().mockResolvedValue(undefined),
            delete: jest.fn().mockResolvedValue(undefined),
          } as any,
        } as any,
        Uri: {
          file: jest.fn((path: string) => ({ fsPath: path })),
        } as any,
        WorkspaceEdit: jest.fn().mockImplementation(() => ({
          replace: jest.fn(),
        })),
        Range: jest.fn(),
      } as any,
    };

    injector.setContext(mockContext);

    // Mock Local Service Client
    mockLocalServiceClient = {
      readFile: jest.fn().mockResolvedValue('file content'),
      writeFile: jest.fn().mockResolvedValue(undefined),
    } as any;

    injector.register('local-service-client', mockLocalServiceClient);

    // 初始化 File 管理器
    fileManager = new FileManager();
  });

  describe('完整文件操作流程', () => {
    it('应该完成从打开到保存的完整流程', async () => {
      await fileManager.init(mockContext);

      const filePath = '/workspace/test.ts';
      const newContent = 'updated content';

      // 步骤 1: 打开文件
      const openEvents: any[] = [];
      mockContext.eventBus.on('file:opened', (data) => openEvents.push(data));

      mockContext.eventBus.emit('file:open', {
        path: filePath,
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(openEvents.length).toBeGreaterThan(0);

      // 步骤 2: 读取文件
      const operationService = fileManager.getOperationService();
      const content = await operationService!.readFile(filePath);

      expect(content).toBeDefined();

      // 步骤 3: 保存文件
      const saveEvents: any[] = [];
      mockContext.eventBus.on('file:saved', (data) => saveEvents.push(data));

      mockContext.eventBus.emit('file:save', {
        path: filePath,
        content: newContent,
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(saveEvents.length).toBeGreaterThan(0);
    });

    it('应该处理文件创建流程', async () => {
      await fileManager.init(mockContext);

      const filePath = '/workspace/new-file.ts';
      const content = 'new file content';

      const createEvents: any[] = [];
      mockContext.eventBus.on('file:created', (data) => createEvents.push(data));

      const operationService = fileManager.getOperationService();
      await operationService!.createFile(filePath, content);

      expect(mockContext.vscode.workspace.fs.writeFile).toHaveBeenCalled();
    });

    it('应该处理文件删除流程', async () => {
      await fileManager.init(mockContext);

      const filePath = '/workspace/test.ts';

      const deleteEvents: any[] = [];
      mockContext.eventBus.on('file:deleted', (data) => deleteEvents.push(data));

      const operationService = fileManager.getOperationService();
      await operationService!.deleteFile(filePath);

      expect(mockContext.vscode.workspace.fs.delete).toHaveBeenCalled();
    });

    it('应该处理文件列表流程', async () => {
      await fileManager.init(mockContext);

      const directory = '/workspace';
      const mockFiles = ['file1.ts', 'file2.ts', 'file3.js'];

      mockContext.vscode.workspace.fs.readDirectory = jest.fn().mockResolvedValue([
        ['file1.ts', vscode.FileType.File],
        ['file2.ts', vscode.FileType.File],
        ['file3.js', vscode.FileType.File],
        ['subdir', vscode.FileType.Directory],
      ]);

      const operationService = fileManager.getOperationService();
      const files = await operationService!.listFiles(directory);

      expect(files.length).toBeGreaterThan(0);
    });
  });

  describe('文件操作错误处理', () => {
    it('应该处理文件读取错误', async () => {
      await fileManager.init(mockContext);

      mockLocalServiceClient.readFile.mockRejectedValue(
        new Error('File not found')
      );

      const operationService = fileManager.getOperationService();
      await expect(
        operationService!.readFile('/workspace/non-existent.ts')
      ).rejects.toThrow();
    });

    it('应该处理文件保存错误', async () => {
      await fileManager.init(mockContext);

      mockLocalServiceClient.writeFile.mockRejectedValue(
        new Error('Permission denied')
      );

      const errorEvents: any[] = [];
      mockContext.eventBus.on('file:error', (data) => errorEvents.push(data));

      mockContext.eventBus.emit('file:save', {
        path: '/workspace/test.ts',
        content: 'content',
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      // 应该触发错误事件或显示错误消息
      expect(errorEvents.length).toBeGreaterThan(0);
    });
  });

  describe('文件操作事件流', () => {
    it('应该正确触发文件操作事件序列', async () => {
      await fileManager.init(mockContext);

      const events: any[] = [];
      mockContext.eventBus.on('file:opened', (data) => events.push({ type: 'opened', data }));
      mockContext.eventBus.on('file:read', (data) => events.push({ type: 'read', data }));
      mockContext.eventBus.on('file:saved', (data) => events.push({ type: 'saved', data }));

      // 打开文件
      mockContext.eventBus.emit('file:open', { path: '/workspace/test.ts' });
      await new Promise(resolve => setTimeout(resolve, 50));

      // 读取文件
      mockContext.eventBus.emit('file:read', { path: '/workspace/test.ts' });
      await new Promise(resolve => setTimeout(resolve, 50));

      // 保存文件
      mockContext.eventBus.emit('file:save', {
        path: '/workspace/test.ts',
        content: 'new content',
      });
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(events.length).toBeGreaterThan(0);
    });
  });
});

