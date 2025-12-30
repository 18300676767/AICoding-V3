/**
 * Chat 输入处理器单元测试
 */

import { ChatInputHandler } from '../../../../src/features/chat/handlers/chat-input-handler';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { ChatStreamService } from '../../../../src/features/chat/services/chat-stream-service';
import { ChatStateService } from '../../../../src/features/chat/services/chat-state-service';
import * as vscode from 'vscode';

describe('ChatInputHandler', () => {
  let handler: ChatInputHandler;
  let mockContext: ModuleContext;
  let mockStreamService: jest.Mocked<ChatStreamService>;
  let mockStateService: jest.Mocked<ChatStateService>;

  beforeEach(() => {
    const eventBus = new EventBus();
    const injector = new DependencyInjector();
    const registry = new ModuleRegistry();

    mockContext = {
      eventBus,
      injector,
      registry,
      vscode: vscode,
    };

    injector.setContext(mockContext);

    // Mock services
    mockStreamService = {
      startStream: jest.fn(),
    } as any;

    mockStateService = {
      createSession: jest.fn().mockReturnValue('session-1'),
      getActiveSession: jest.fn().mockReturnValue({ id: 'session-1' }),
      addMessage: jest.fn(),
    } as any;

    injector.register('chat-stream-service', mockStreamService);
    injector.register('chat-state-service', mockStateService);

    handler = new ChatInputHandler(mockContext);
  });

  describe('handle', () => {
    it('应该能够处理 Chat 输入', async () => {
      const mockAbortController = {
        signal: { aborted: false },
        abort: jest.fn(),
      };

      mockStreamService.startStream.mockResolvedValue(mockAbortController as any);

      await handler.handle({
        message: 'Hello',
        sessionId: 'session-1',
      });

      expect(mockStreamService.startStream).toHaveBeenCalledWith(
        'session-1',
        expect.objectContaining({
          message: 'Hello',
        })
      );
    });

    it('应该添加用户消息到会话', async () => {
      const mockAbortController = {
        signal: { aborted: false },
        abort: jest.fn(),
      };

      mockStreamService.startStream.mockResolvedValue(mockAbortController as any);

      await handler.handle({
        message: 'Hello',
        sessionId: 'session-1',
      });

      expect(mockStateService.addMessage).toHaveBeenCalledWith(
        'session-1',
        expect.objectContaining({
          role: 'user',
          content: 'Hello',
        })
      );
    });

    it('应该在会话不存在时创建新会话', async () => {
      mockStateService.getActiveSession.mockReturnValue(undefined);
      const mockAbortController = {
        signal: { aborted: false },
        abort: jest.fn(),
      };

      mockStreamService.startStream.mockResolvedValue(mockAbortController as any);

      await handler.handle({
        message: 'Hello',
      });

      expect(mockStateService.createSession).toHaveBeenCalled();
    });

    it('应该能够中止流式响应', async () => {
      const mockAbortController = {
        signal: { aborted: false },
        abort: jest.fn(),
      };

      mockStreamService.startStream.mockResolvedValue(mockAbortController as any);

      await handler.handle({
        message: 'Hello',
        sessionId: 'session-1',
      });

      handler.abort('session-1');

      expect(mockAbortController.abort).toHaveBeenCalled();
    });

    it('应该发送输入处理事件', async () => {
      const mockAbortController = {
        signal: { aborted: false },
        abort: jest.fn(),
      };

      mockStreamService.startStream.mockResolvedValue(mockAbortController as any);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await handler.handle({
        message: 'Hello',
        sessionId: 'session-1',
      });

      expect(eventSpy).toHaveBeenCalledWith('chat:input:processed', expect.objectContaining({
        sessionId: 'session-1',
      }));
    });
  });

  describe('abort', () => {
    it('应该能够中止流式响应', async () => {
      const mockAbortController = {
        signal: { aborted: false },
        abort: jest.fn(),
      };

      mockStreamService.startStream.mockResolvedValue(mockAbortController as any);

      await handler.handle({
        message: 'Hello',
        sessionId: 'session-1',
      });

      handler.abort('session-1');

      expect(mockAbortController.abort).toHaveBeenCalled();
    });

    it('应该在流不存在时不抛出错误', () => {
      expect(() => {
        handler.abort('non-existent-session');
      }).not.toThrow();
    });
  });
});

