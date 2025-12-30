/**
 * Workspace 快照服务单元测试
 */

import { WorkspaceSnapshotService } from '../../../../src/features/workspace/services/workspace-snapshot-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { LocalServiceClient } from '../../../../src/communication/local-service/client';
import * as vscode from 'vscode';

describe('WorkspaceSnapshotService', () => {
  let service: WorkspaceSnapshotService;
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
      generateProjectSnapshot: jest.fn(),
    } as any;

    injector.register('local-service-client', mockLocalServiceClient);

    service = new WorkspaceSnapshotService(mockContext);
  });

  describe('generateSnapshot', () => {
    it('应该能够生成项目快照', async () => {
      mockLocalServiceClient.generateProjectSnapshot.mockResolvedValue({
        snapshot: {
          id: 'snapshot-1',
          generatedAt: new Date().toISOString(),
          summaryText: 'Snapshot summary',
        },
        savedTo: '/path/to/snapshot.json',
      } as any);

      const snapshot = await service.generateSnapshot({
        save: true,
      });

      expect(snapshot).toBeDefined();
      expect(snapshot.id).toBe('snapshot-1');
    });

    it('应该使用工作区根目录', async () => {
      mockLocalServiceClient.generateProjectSnapshot.mockResolvedValue({
        snapshot: {
          id: 'snapshot-1',
          generatedAt: new Date().toISOString(),
          summaryText: 'Snapshot summary',
        },
      } as any);

      await service.generateSnapshot({
        save: false,
        workspaceRoot: '/custom/workspace',
      });

      expect(mockLocalServiceClient.generateProjectSnapshot).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceRoot: '/custom/workspace',
        })
      );
    });

    it('应该发送快照生成事件', async () => {
      mockLocalServiceClient.generateProjectSnapshot.mockResolvedValue({
        snapshot: {
          id: 'snapshot-1',
          generatedAt: new Date().toISOString(),
          summaryText: 'Snapshot summary',
        },
      } as any);

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.generateSnapshot({
        save: false,
      });

      expect(eventSpy).toHaveBeenCalledWith('workspace:snapshot:generated', expect.objectContaining({
        snapshotId: 'snapshot-1',
      }));
    });

    it('应该在生成失败时发送错误事件', async () => {
      mockLocalServiceClient.generateProjectSnapshot.mockRejectedValue(
        new Error('Snapshot generation failed')
      );

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await expect(
        service.generateSnapshot({ save: false })
      ).rejects.toThrow();

      expect(eventSpy).toHaveBeenCalledWith('workspace:snapshot:error', expect.objectContaining({
        error: expect.any(String),
      }));
    });
  });

  describe('getSnapshot', () => {
    it('应该能够获取快照', async () => {
      // 先生成快照
      mockLocalServiceClient.generateProjectSnapshot.mockResolvedValue({
        snapshot: {
          id: 'snapshot-1',
          generatedAt: new Date().toISOString(),
          summaryText: 'Snapshot summary',
        },
      } as any);

      await service.generateSnapshot({ save: false });

      // 获取快照
      const snapshot = service.getSnapshot('snapshot-1');
      expect(snapshot).toBeDefined();
    });

    it('应该在快照不存在时返回 undefined', () => {
      const snapshot = service.getSnapshot('non-existent-snapshot');
      expect(snapshot).toBeUndefined();
    });
  });
});

