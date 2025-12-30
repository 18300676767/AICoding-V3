/**
 * 快速问答动作处理器单元测试
 */

import { QuickQuestionActionHandler } from '../../../../src/features/editor/actions/quick-question-action-handler';
import { EditorContextService } from '../../../../src/features/editor/services/editor-context-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('QuickQuestionActionHandler', () => {
  let handler: QuickQuestionActionHandler;
  let mockContext: ModuleContext;
  let mockEditorContextService: jest.Mocked<EditorContextService>;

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
          activeTextEditor: {
            document: {
              fileName: '/workspace/test.ts',
            },
          } as any,
          showInputBox: jest.fn(),
          showWarningMessage: jest.fn(),
          showInformationMessage: jest.fn(),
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

    // Mock Editor Context Service
    mockEditorContextService = {
      getContext: jest.fn().mockResolvedValue({
        filePath: '/workspace/test.ts',
        language: 'typescript',
        selectedText: 'selected code',
        cursorPosition: { line: 5, character: 10 },
        currentLine: 'const x = 1;',
        imports: [],
      }),
    } as any;

    injector.register('editor-context-service', mockEditorContextService);

    handler = new QuickQuestionActionHandler(mockContext);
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
        'aicoding.quickQuestion',
        expect.any(Function)
      );
    });

    it('应该监听快速问答事件', async () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'on');

      await handler.init(mockContext);

      expect(eventSpy).toHaveBeenCalledWith(
        'editor:action:quick-question',
        expect.any(Function)
      );
    });

    it('应该在服务未注册时创建新实例', async () => {
      const newInjector = new DependencyInjector();
      newInjector.setContext(mockContext);
      const newContext = {
        ...mockContext,
        injector: newInjector,
      };

      await handler.init(newContext);

      expect(newInjector.has('editor-context-service')).toBe(true);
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

  describe('handleQuickQuestion', () => {
    beforeEach(async () => {
      await handler.init(mockContext);
    });

    it('应该处理快速问答', async () => {
      (mockContext.vscode.window.showInputBox as jest.Mock).mockResolvedValue('How to optimize this?');

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler['handleQuickQuestion']();

      expect(mockEditorContextService.getContext).toHaveBeenCalled();
      expect(eventSpy).toHaveBeenCalledWith(
        'chat:action:quick-question',
        expect.objectContaining({
          question: 'How to optimize this?',
        })
      );
    });

    it('应该在编辑器不存在时显示警告', async () => {
      mockEditorContextService.getContext.mockResolvedValue(null);
      const showWarningSpy = jest.spyOn(mockContext.vscode.window, 'showWarningMessage');

      await handler['handleQuickQuestion']();

      expect(showWarningSpy).toHaveBeenCalledWith('请先打开一个文件');
    });

    it('应该在用户取消输入时不发送事件', async () => {
      (mockContext.vscode.window.showInputBox as jest.Mock).mockResolvedValue(undefined);

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler['handleQuickQuestion']();

      expect(eventSpy).not.toHaveBeenCalledWith(
        'chat:action:quick-question',
        expect.any(Object)
      );
    });

    it('应该显示信息提示', async () => {
      (mockContext.vscode.window.showInputBox as jest.Mock).mockResolvedValue('Test question');
      const showInfoSpy = jest.spyOn(mockContext.vscode.window, 'showInformationMessage');

      await handler['handleQuickQuestion']();

      expect(showInfoSpy).toHaveBeenCalled();
    });

    it('应该包含编辑器上下文', async () => {
      (mockContext.vscode.window.showInputBox as jest.Mock).mockResolvedValue('Test question');

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler['handleQuickQuestion']();

      expect(eventSpy).toHaveBeenCalledWith(
        'chat:action:quick-question',
        expect.objectContaining({
          context: expect.objectContaining({
            filePath: '/workspace/test.ts',
          }),
        })
      );
    });
  });
});

