/**
 * Session 持久化服务单元测试
 */

import { SessionPersistenceService } from '../../../../src/features/session/services/session-persistence-service';
import { SessionMetadata, SessionStatus } from '../../../../src/features/session/services/session-state-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('SessionPersistenceService', () => {
  let service: SessionPersistenceService;
  let mockContext: ModuleContext;
  let tempDir: string;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

    // 创建临时目录
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'session-test-'));

    // Mock extensionContext
    const mockExtensionContext = {
      globalStorageUri: {
        fsPath: tempDir,
      },
    } as any;

    mockContext = {
      eventBus,
      injector,
      registry,
      vscode: vscode,
      extensionContext: mockExtensionContext,
    };

    injector.setContext(mockContext);
    service = new SessionPersistenceService(mockContext);
  });

  afterEach(() => {
    // 清理临时目录
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
    service.dispose();
  });

  describe('saveSessions', () => {
    it('应该能够保存 Session 数据', async () => {
      const sessions: SessionMetadata[] = [
        {
          id: 'session-1',
          name: 'Session 1',
          status: SessionStatus.ACTIVE,
          createdAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
        },
        {
          id: 'session-2',
          name: 'Session 2',
          status: SessionStatus.INACTIVE,
          createdAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
        },
      ];

      await service.saveSessions(sessions, 'session-1');

      // 验证文件已创建
      const storagePath = path.join(tempDir, 'sessions.json');
      expect(fs.existsSync(storagePath)).toBe(true);

      // 验证文件内容
      const content = fs.readFileSync(storagePath, 'utf-8');
      const data = JSON.parse(content);
      expect(data.sessions).toHaveLength(2);
      expect(data.activeSessionId).toBe('session-1');
    });

    it('应该发送保存成功事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
      const sessions: SessionMetadata[] = [];

      await service.saveSessions(sessions, null);

      expect(eventSpy).toHaveBeenCalledWith('session:persistence:saved', expect.objectContaining({
        sessionCount: 0,
      }));
    });

    it('应该在存储路径不可用时静默失败', async () => {
      const serviceWithoutPath = new SessionPersistenceService({
        ...mockContext,
        extensionContext: undefined,
      });

      const sessions: SessionMetadata[] = [];
      await expect(serviceWithoutPath.saveSessions(sessions, null)).resolves.not.toThrow();
    });
  });

  describe('loadSessions', () => {
    it('应该能够加载 Session 数据', async () => {
      const sessions: SessionMetadata[] = [
        {
          id: 'session-1',
          name: 'Session 1',
          status: SessionStatus.ACTIVE,
          createdAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
        },
      ];

      // 先保存
      await service.saveSessions(sessions, 'session-1');

      // 创建新服务实例来加载
      const newService = new SessionPersistenceService(mockContext);
      const result = await newService.loadSessions();

      expect(result.sessions).toHaveLength(1);
      expect(result.sessions[0].id).toBe('session-1');
      expect(result.activeSessionId).toBe('session-1');

      newService.dispose();
    });

    it('应该在文件不存在时返回空数据', async () => {
      const result = await service.loadSessions();

      expect(result.sessions).toHaveLength(0);
      expect(result.activeSessionId).toBeNull();
    });

    it('应该在文件格式无效时返回空数据', async () => {
      const storagePath = path.join(tempDir, 'sessions.json');
      fs.writeFileSync(storagePath, 'invalid json', 'utf-8');

      const result = await service.loadSessions();

      expect(result.sessions).toHaveLength(0);
    });

    it('应该发送加载成功事件', async () => {
      const sessions: SessionMetadata[] = [
        {
          id: 'session-1',
          name: 'Session 1',
          status: SessionStatus.ACTIVE,
          createdAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
        },
      ];

      await service.saveSessions(sessions, 'session-1');

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
      await service.loadSessions();

      expect(eventSpy).toHaveBeenCalledWith('session:persistence:loaded', expect.objectContaining({
        sessionCount: 1,
      }));
    });

    it('应该在存储路径不可用时返回空数据', async () => {
      const serviceWithoutPath = new SessionPersistenceService({
        ...mockContext,
        extensionContext: undefined,
      });

      const result = await serviceWithoutPath.loadSessions();
      expect(result.sessions).toHaveLength(0);
      expect(result.activeSessionId).toBeNull();

      serviceWithoutPath.dispose();
    });
  });

  describe('deletePersistedData', () => {
    it('应该能够删除持久化数据', async () => {
      const sessions: SessionMetadata[] = [
        {
          id: 'session-1',
          name: 'Session 1',
          status: SessionStatus.ACTIVE,
          createdAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
        },
      ];

      await service.saveSessions(sessions, 'session-1');
      const storagePath = path.join(tempDir, 'sessions.json');
      expect(fs.existsSync(storagePath)).toBe(true);

      await service.deletePersistedData();
      expect(fs.existsSync(storagePath)).toBe(false);
    });

    it('应该在文件不存在时不抛出错误', async () => {
      await expect(service.deletePersistedData()).resolves.not.toThrow();
    });
  });

  describe('dispose', () => {
    it('应该清理自动保存定时器', () => {
      const service = new SessionPersistenceService(mockContext);
      service.dispose();

      // 验证没有抛出错误
      expect(() => service.dispose()).not.toThrow();
    });
  });
});

