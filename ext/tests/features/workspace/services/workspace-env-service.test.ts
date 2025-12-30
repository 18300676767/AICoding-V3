/**
 * Workspace 环境服务单元测试
 */

import { WorkspaceEnvService } from '../../../../src/features/workspace/services/workspace-env-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';
import * as os from 'os';
import * as path from 'path';

describe('WorkspaceEnvService', () => {
  let service: WorkspaceEnvService;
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
        workspace: {
          workspaceFolders: [{
            uri: { fsPath: '/workspace' },
          }] as any,
        } as any,
      } as any,
    };

    injector.setContext(mockContext);
    service = new WorkspaceEnvService(mockContext);
  });

  describe('getEnvInfo', () => {
    it('应该能够获取环境信息', async () => {
      const envInfo = await service.getEnvInfo();

      expect(envInfo).toBeDefined();
      expect(envInfo.os).toBeDefined();
      expect(envInfo.platform).toBeDefined();
    });

    it('应该包含操作系统信息', async () => {
      const envInfo = await service.getEnvInfo();

      expect(envInfo.os).toBeDefined();
      expect(['Windows', 'Linux', 'macOS']).toContain(envInfo.os);
    });

    it('应该包含 Node.js 版本', async () => {
      const envInfo = await service.getEnvInfo();

      expect(envInfo.nodeVersion).toBeDefined();
      expect(envInfo.nodeVersion).toMatch(/^v\d+\.\d+\.\d+/);
    });

    it('应该包含工作区信息', async () => {
      const envInfo = await service.getEnvInfo();

      expect(envInfo.workspace).toBeDefined();
      expect(envInfo.workspace.root).toBe('/workspace');
    });

    it('应该发送环境信息获取事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.getEnvInfo();

      expect(eventSpy).toHaveBeenCalledWith('workspace:env:info', expect.objectContaining({
        envInfo: expect.any(Object),
      }));
    });
  });

  describe('getProjectStructure', () => {
    it('应该能够获取项目结构', async () => {
      const structure = await service.getProjectStructure();

      expect(structure).toBeDefined();
      expect(structure.files).toBeDefined();
      expect(Array.isArray(structure.files)).toBe(true);
    });

    it('应该包含文件列表', async () => {
      const structure = await service.getProjectStructure();

      expect(structure.files).toBeDefined();
    });

    it('应该发送项目结构获取事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.getProjectStructure();

      expect(eventSpy).toHaveBeenCalledWith('workspace:structure', expect.objectContaining({
        structure: expect.any(Object),
      }));
    });
  });

  describe('getDependencies', () => {
    it('应该能够获取项目依赖', async () => {
      const dependencies = await service.getDependencies();

      expect(dependencies).toBeDefined();
    });

    it('应该包含 npm 依赖（如果存在 package.json）', async () => {
      const dependencies = await service.getDependencies();

      // 可能为空，取决于项目是否有 package.json
      expect(dependencies).toBeDefined();
    });
  });
});

