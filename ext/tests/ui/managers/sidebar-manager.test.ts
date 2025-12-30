/**
 * Sidebar 管理器单元测试
 */

import { SidebarManager } from '../../../../src/ui/managers/sidebar-manager';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('SidebarManager', () => {
  let manager: SidebarManager;
  let mockContext: ModuleContext;
  let mockExtensionContext: vscode.ExtensionContext;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

    mockExtensionContext = {
      extensionUri: vscode.Uri.file('/test/extension'),
      subscriptions: [],
    } as any;

    mockContext = {
      eventBus,
      injector,
      registry,
      vscode: {
        ...vscode,
        window: {
          registerWebviewViewProvider: jest.fn().mockReturnValue({
            dispose: jest.fn(),
          }),
          showInformationMessage: jest.fn(),
        } as any,
        commands: {
          executeCommand: jest.fn(),
        } as any,
      } as any,
      extensionContext: mockExtensionContext,
    };

    injector.setContext(mockContext);
    manager = new SidebarManager();
  });

  describe('init', () => {
    it('应该能够初始化 Sidebar 管理器', async () => {
      await manager.init(mockContext);

      const provider = manager.getProvider();
      expect(provider).toBeDefined();
    });

    it('应该在缺少 ExtensionContext 时抛出错误', async () => {
      const contextWithoutExtension = {
        ...mockContext,
        extensionContext: undefined,
      };

      await expect(
        manager.init(contextWithoutExtension as any)
      ).rejects.toThrow('ExtensionContext is required');
    });

    it('应该注册侧边栏视图提供者', async () => {
      const registerSpy = jest.spyOn(mockContext.vscode.window, 'registerWebviewViewProvider');

      await manager.init(mockContext);

      expect(registerSpy).toHaveBeenCalled();
    });

    it('应该监听侧边栏相关事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');

      await manager.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith('ui:sidebar:show', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('ui:sidebar:hide', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('ui:sidebar:message', expect.any(Function));
    });
  });

  describe('destroy', () => {
    it('应该能够销毁 Sidebar 管理器', async () => {
      await manager.init(mockContext);
      const provider = manager.getProvider();
      const disposeSpy = jest.spyOn(provider!, 'dispose');

      await manager.destroy();

      expect(disposeSpy).toHaveBeenCalled();
    });
  });

  describe('show', () => {
    it('应该能够显示侧边栏', async () => {
      await manager.init(mockContext);
      const executeCommandSpy = jest.spyOn(mockContext.vscode.commands, 'executeCommand');

      manager.show();

      expect(executeCommandSpy).toHaveBeenCalledWith(
        'aicodingMainView.focus'
      );
    });

    it('应该在上下文不存在时不执行操作', () => {
      expect(() => {
        manager.show();
      }).not.toThrow();
    });
  });

  describe('hide', () => {
    it('应该能够隐藏侧边栏', async () => {
      await manager.init(mockContext);
      const executeCommandSpy = jest.spyOn(mockContext.vscode.commands, 'executeCommand');

      manager.hide();

      expect(executeCommandSpy).toHaveBeenCalledWith(
        'workbench.action.toggleSidebarVisibility'
      );
    });
  });

  describe('sendMessage', () => {
    it('应该能够发送消息到侧边栏', async () => {
      await manager.init(mockContext);
      const provider = manager.getProvider();
      const postMessageSpy = jest.spyOn(provider!, 'postMessage');

      const message = { type: 'TEST_MESSAGE', data: 'test' };
      manager.sendMessage(message);

      expect(postMessageSpy).toHaveBeenCalledWith(message);
    });

    it('应该在提供者不存在时不发送消息', () => {
      expect(() => {
        manager.sendMessage({ type: 'TEST_MESSAGE' });
      }).not.toThrow();
    });
  });

  describe('事件处理', () => {
    beforeEach(async () => {
      await manager.init(mockContext);
    });

    it('应该处理显示事件', () => {
      const showSpy = jest.spyOn(manager, 'show');
      mockContext.eventBus.emit('ui:sidebar:show');

      expect(showSpy).toHaveBeenCalled();
    });

    it('应该处理隐藏事件', () => {
      const hideSpy = jest.spyOn(manager, 'hide');
      mockContext.eventBus.emit('ui:sidebar:hide');

      expect(hideSpy).toHaveBeenCalled();
    });

    it('应该处理消息事件', () => {
      const sendMessageSpy = jest.spyOn(manager, 'sendMessage');
      const message = { type: 'TEST_MESSAGE' };

      mockContext.eventBus.emit('ui:sidebar:message', message);

      expect(sendMessageSpy).toHaveBeenCalledWith(message);
    });
  });

  describe('getProvider', () => {
    it('应该返回侧边栏提供者', async () => {
      await manager.init(mockContext);

      const provider = manager.getProvider();
      expect(provider).toBeDefined();
    });

    it('应该在未初始化时返回 null', () => {
      const provider = manager.getProvider();
      expect(provider).toBeNull();
    });
  });
});

