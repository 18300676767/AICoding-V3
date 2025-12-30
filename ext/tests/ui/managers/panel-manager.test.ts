/**
 * Panel 管理器单元测试
 */

import { PanelManager } from '../../../../src/ui/managers/panel-manager';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('PanelManager', () => {
  let manager: PanelManager;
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
          createWebviewPanel: jest.fn().mockReturnValue({
            webview: {
              postMessage: jest.fn(),
              onDidReceiveMessage: jest.fn(),
            },
            reveal: jest.fn(),
            onDidDispose: jest.fn(),
            dispose: jest.fn(),
          }),
        } as any,
        commands: {
          registerCommand: jest.fn().mockReturnValue({
            dispose: jest.fn(),
          }),
        } as any,
      } as any,
      extensionContext: mockExtensionContext,
    };

    injector.setContext(mockContext);
    manager = new PanelManager();
  });

  describe('init', () => {
    it('应该能够初始化 Panel 管理器', async () => {
      await manager.init(mockContext);

      // 验证没有抛出错误
      expect(true).toBe(true);
    });

    it('应该注册命令', async () => {
      const registerCommandSpy = jest.spyOn(mockContext.vscode.commands, 'registerCommand');

      await manager.init(mockContext);

      expect(registerCommandSpy).toHaveBeenCalledWith(
        'aicoding.showPanel',
        expect.any(Function)
      );
      expect(registerCommandSpy).toHaveBeenCalledWith(
        'aicoding.closePanel',
        expect.any(Function)
      );
    });

    it('应该监听面板相关事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');

      await manager.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith('ui:panel:show', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('ui:panel:hide', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('ui:panel:message', expect.any(Function));
    });
  });

  describe('destroy', () => {
    it('应该能够销毁 Panel 管理器', async () => {
      await manager.init(mockContext);
      await manager.createOrShow();

      const panel = manager.getCurrentPanel();
      const disposeSpy = jest.spyOn(panel!, 'dispose');

      await manager.destroy();

      expect(disposeSpy).toHaveBeenCalled();
    });
  });

  describe('createOrShow', () => {
    it('应该能够创建新面板', async () => {
      await manager.init(mockContext);
      const createWebviewPanelSpy = jest.spyOn(mockContext.vscode.window, 'createWebviewPanel');

      manager.createOrShow();

      expect(createWebviewPanelSpy).toHaveBeenCalled();
    });

    it('应该在面板已存在时显示它', async () => {
      await manager.init(mockContext);
      await manager.createOrShow();

      const panel = manager.getCurrentPanel();
      const revealSpy = jest.spyOn(panel!, 'reveal');

      manager.createOrShow();

      expect(revealSpy).toHaveBeenCalled();
    });

    it('应该在缺少 ExtensionContext 时抛出错误', async () => {
      const contextWithoutExtension = {
        ...mockContext,
        extensionContext: undefined,
      };

      await manager.init(contextWithoutExtension as any);

      expect(() => {
        manager.createOrShow();
      }).toThrow('ExtensionContext is required');
    });
  });

  describe('close', () => {
    it('应该能够关闭面板', async () => {
      await manager.init(mockContext);
      await manager.createOrShow();

      const panel = manager.getCurrentPanel();
      const disposeSpy = jest.spyOn(panel!, 'dispose');

      manager.close();

      expect(disposeSpy).toHaveBeenCalled();
      expect(manager.getCurrentPanel()).toBeNull();
    });

    it('应该在面板不存在时不执行操作', async () => {
      await manager.init(mockContext);

      expect(() => {
        manager.close();
      }).not.toThrow();
    });
  });

  describe('sendMessage', () => {
    it('应该能够发送消息到面板', async () => {
      await manager.init(mockContext);
      await manager.createOrShow();

      const panel = manager.getCurrentPanel();
      const postMessageSpy = jest.spyOn(panel!, 'postMessage');

      const message = { type: 'TEST_MESSAGE', data: 'test' };
      manager.sendMessage(message);

      expect(postMessageSpy).toHaveBeenCalledWith(message);
    });

    it('应该在面板不存在时不发送消息', async () => {
      await manager.init(mockContext);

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
      const createOrShowSpy = jest.spyOn(manager, 'createOrShow');
      mockContext.eventBus.emit('ui:panel:show');

      expect(createOrShowSpy).toHaveBeenCalled();
    });

    it('应该处理隐藏事件', () => {
      const closeSpy = jest.spyOn(manager, 'close');
      mockContext.eventBus.emit('ui:panel:hide');

      expect(closeSpy).toHaveBeenCalled();
    });

    it('应该处理消息事件', () => {
      const sendMessageSpy = jest.spyOn(manager, 'sendMessage');
      const message = { type: 'TEST_MESSAGE' };

      mockContext.eventBus.emit('ui:panel:message', message);

      expect(sendMessageSpy).toHaveBeenCalledWith(message);
    });
  });

  describe('getCurrentPanel', () => {
    it('应该返回当前面板', async () => {
      await manager.init(mockContext);
      await manager.createOrShow();

      const panel = manager.getCurrentPanel();
      expect(panel).toBeDefined();
    });

    it('应该在面板不存在时返回 null', async () => {
      await manager.init(mockContext);

      const panel = manager.getCurrentPanel();
      expect(panel).toBeNull();
    });
  });
});

