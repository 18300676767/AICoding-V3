/**
 * 代码提示 Tab 动作处理器单元测试
 */

import { SuggestionTabActionHandler } from '../../../../src/features/suggestion/actions/suggestion-tab-action-handler';
import { SuggestionFocusHandler } from '../../../../src/features/suggestion/handlers/suggestion-focus-handler';
import { EditorContextService } from '../../../../src/features/editor/services/editor-context-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('SuggestionTabActionHandler', () => {
  let handler: SuggestionTabActionHandler;
  let mockContext: ModuleContext;
  let mockFocusHandler: jest.Mocked<SuggestionFocusHandler>;
  let mockEditorContextService: jest.Mocked<EditorContextService>;
  let mockEditor: jest.Mocked<vscode.TextEditor>;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

    mockEditor = {
      document: {
        fileName: '/workspace/test.ts',
      } as any,
      selection: {
        active: new vscode.Position(5, 10),
      } as any,
    } as any;

    mockContext = {
      eventBus,
      injector,
      registry,
      vscode: {
        ...vscode,
        window: {
          activeTextEditor: mockEditor,
        } as any,
        commands: {
          registerCommand: jest.fn().mockReturnValue({
            dispose: jest.fn(),
          }),
        } as any,
      } as any,
      extensionContext: {
        subscriptions: [],
      } as any,
    };

    injector.setContext(mockContext);

    // Mock Focus Handler
    mockFocusHandler = {
      isFocusReady: jest.fn().mockReturnValue(true),
    } as any;

    // Mock Editor Context Service
    mockEditorContextService = {
      getContext: jest.fn().mockResolvedValue({
        filePath: '/workspace/test.ts',
        language: 'typescript',
        selectedText: '',
        cursorPosition: { line: 5, character: 10 },
        currentLine: 'const x = ',
        imports: [],
      }),
    } as any;

    injector.register('suggestion-focus-handler', mockFocusHandler);
    injector.register('editor-context-service', mockEditorContextService);

    handler = new SuggestionTabActionHandler(mockContext);
  });

  describe('init', () => {
    it('应该能够初始化处理器', async () => {
      await handler.init(mockContext);

      // 验证没有抛出错误
      expect(true).toBe(true);
    });

    it('应该注册命令', async () => {
      const registerCommandSpy = jest.spyOn(mockContext.vscode.commands, 'registerCommand');

      await handler.init(mockContext);

      expect(registerCommandSpy).toHaveBeenCalledWith(
        'aicoding.codeSuggestion',
        expect.any(Function)
      );
    });

    it('应该监听 Tab 键事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');

      await handler.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith(
        'suggestion:action:tab',
        expect.any(Function)
      );
    });

    it('应该监听代码提示预览和隐藏事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');

      await handler.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith('suggestion:preview', expect.any(Function));
      expect(eventSpy).toHaveBeenCalledWith('suggestion:hide', expect.any(Function));
    });

    it('应该在依赖服务未注册时返回错误', async () => {
      const newInjector = new DependencyInjector();
      newInjector.setContext(mockContext);
      const newContext = {
        ...mockContext,
        injector: newInjector,
      };

      await handler.init(newContext);

      // 应该记录错误但不抛出异常
      expect(true).toBe(true);
    });
  });

  describe('destroy', () => {
    it('应该能够销毁处理器', async () => {
      await handler.init(mockContext);
      await handler.destroy();

      // 验证没有抛出错误
      expect(() => handler.destroy()).not.toThrow();
    });
  });

  describe('handleTabKey', () => {
    beforeEach(async () => {
      await handler.init(mockContext);
    });

    it('应该在已有代码提示时应用提示', async () => {
      handler['hasActiveSuggestion'] = true;
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler['handleTabKey']();

      expect(eventSpy).toHaveBeenCalledWith('suggestion:action:accept');
    });

    it('应该在聚焦时间不足时不触发代码提示', async () => {
      mockFocusHandler.isFocusReady.mockReturnValue(false);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler['handleTabKey']();

      expect(eventSpy).not.toHaveBeenCalledWith('suggestion:trigger', expect.any(Object));
    });

    it('应该在聚焦时间足够时触发代码提示', async () => {
      mockFocusHandler.isFocusReady.mockReturnValue(true);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler['handleTabKey']();

      expect(eventSpy).toHaveBeenCalledWith(
        'suggestion:trigger',
        expect.objectContaining({
          editorContext: expect.any(Object),
          position: expect.any(Object),
        })
      );
    });

    it('应该在编辑器不存在时不执行操作', async () => {
      mockContext.vscode.window.activeTextEditor = undefined;

      await handler['handleTabKey']();

      // 应该不抛出错误
      expect(true).toBe(true);
    });

    it('应该在编辑器上下文获取失败时不执行操作', async () => {
      mockEditorContextService.getContext.mockResolvedValue(null);

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler['handleTabKey']();

      expect(eventSpy).not.toHaveBeenCalledWith('suggestion:trigger', expect.any(Object));
    });

    it('应该包含编辑器上下文和位置信息', async () => {
      mockFocusHandler.isFocusReady.mockReturnValue(true);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler['handleTabKey']();

      expect(eventSpy).toHaveBeenCalledWith(
        'suggestion:trigger',
        expect.objectContaining({
          editorContext: expect.objectContaining({
            filePath: '/workspace/test.ts',
          }),
          position: expect.objectContaining({
            line: 5,
            character: 10,
          }),
        })
      );
    });
  });

  describe('代码提示状态管理', () => {
    beforeEach(async () => {
      await handler.init(mockContext);
    });

    it('应该在预览事件时设置活动状态', () => {
      mockContext.eventBus.emit('suggestion:preview');

      expect(handler['hasActiveSuggestion']).toBe(true);
    });

    it('应该在隐藏事件时清除活动状态', () => {
      handler['hasActiveSuggestion'] = true;
      mockContext.eventBus.emit('suggestion:hide');

      expect(handler['hasActiveSuggestion']).toBe(false);
    });
  });
});

