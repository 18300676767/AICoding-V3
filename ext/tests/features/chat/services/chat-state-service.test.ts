/**
 * Chat 状态服务单元测试
 */

import { ChatStateService, ChatMessage, ChatSession } from '../../../../src/features/chat/services/chat-state-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import * as vscode from 'vscode';

describe('ChatStateService', () => {
  let service: ChatStateService;
  let mockContext: ModuleContext;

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
    service = new ChatStateService(mockContext);
  });

  describe('createSession', () => {
    it('应该能够创建 Chat 会话', () => {
      const sessionId = service.createSession('Session 1');

      expect(sessionId).toBeDefined();
      expect(typeof sessionId).toBe('string');

      const session = service.getSession(sessionId);
      expect(session).toBeDefined();
      expect(session?.name).toBe('Session 1');
    });

    it('应该发送会话创建事件', () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
      const sessionId = service.createSession('Session 1');

      expect(eventSpy).toHaveBeenCalledWith('chat:session:created', expect.objectContaining({
        sessionId,
      }));
    });
  });

  describe('getSession', () => {
    it('应该能够获取会话', () => {
      const sessionId = service.createSession('Session 1');
      const session = service.getSession(sessionId);

      expect(session).toBeDefined();
      expect(session?.name).toBe('Session 1');
    });

    it('应该在会话不存在时返回 undefined', () => {
      const session = service.getSession('non-existent-session');
      expect(session).toBeUndefined();
    });
  });

  describe('getAllSessions', () => {
    it('应该返回所有会话', () => {
      service.createSession('Session 1');
      service.createSession('Session 2');

      const sessions = service.getAllSessions();
      expect(sessions).toHaveLength(2);
    });
  });

  describe('addMessage', () => {
    it('应该能够添加消息', () => {
      const sessionId = service.createSession('Session 1');
      const message: ChatMessage = {
        id: 'msg-1',
        role: 'user',
        content: 'Hello',
        timestamp: Date.now(),
      };

      service.addMessage(sessionId, message);

      const session = service.getSession(sessionId);
      expect(session?.messages).toHaveLength(1);
      expect(session?.messages[0].content).toBe('Hello');
    });

    it('应该发送消息添加事件', () => {
      const sessionId = service.createSession('Session 1');
      const message: ChatMessage = {
        id: 'msg-1',
        role: 'user',
        content: 'Hello',
        timestamp: Date.now(),
      };

      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
      service.addMessage(sessionId, message);

      expect(eventSpy).toHaveBeenCalledWith('chat:message:added', expect.objectContaining({
        sessionId,
        message,
      }));
    });

    it('应该在会话不存在时抛出错误', () => {
      const message: ChatMessage = {
        id: 'msg-1',
        role: 'user',
        content: 'Hello',
        timestamp: Date.now(),
      };

      expect(() => {
        service.addMessage('non-existent-session', message);
      }).toThrow();
    });
  });

  describe('getMessages', () => {
    it('应该返回会话的所有消息', () => {
      const sessionId = service.createSession('Session 1');
      const message1: ChatMessage = {
        id: 'msg-1',
        role: 'user',
        content: 'Hello',
        timestamp: Date.now(),
      };
      const message2: ChatMessage = {
        id: 'msg-2',
        role: 'assistant',
        content: 'Hi there',
        timestamp: Date.now(),
      };

      service.addMessage(sessionId, message1);
      service.addMessage(sessionId, message2);

      const messages = service.getMessages(sessionId);
      expect(messages).toHaveLength(2);
    });

    it('应该在会话不存在时返回空数组', () => {
      const messages = service.getMessages('non-existent-session');
      expect(messages).toEqual([]);
    });
  });

  describe('setActiveSession', () => {
    it('应该能够设置活跃会话', () => {
      const sessionId1 = service.createSession('Session 1');
      const sessionId2 = service.createSession('Session 2');

      service.setActiveSession(sessionId2);

      const activeSession = service.getActiveSession();
      expect(activeSession?.id).toBe(sessionId2);
    });

    it('应该发送会话激活事件', () => {
      const sessionId = service.createSession('Session 1');
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      service.setActiveSession(sessionId);

      expect(eventSpy).toHaveBeenCalledWith('chat:session:activated', expect.objectContaining({
        sessionId,
      }));
    });
  });

  describe('getActiveSession', () => {
    it('应该返回活跃会话', () => {
      const sessionId = service.createSession('Session 1');
      service.setActiveSession(sessionId);

      const activeSession = service.getActiveSession();
      expect(activeSession).toBeDefined();
      expect(activeSession?.id).toBe(sessionId);
    });

    it('应该在没有任何活跃会话时返回 undefined', () => {
      const activeSession = service.getActiveSession();
      expect(activeSession).toBeUndefined();
    });
  });

  describe('deleteSession', () => {
    it('应该能够删除会话', () => {
      const sessionId = service.createSession('Session 1');
      service.deleteSession(sessionId);

      const session = service.getSession(sessionId);
      expect(session).toBeUndefined();
    });

    it('应该发送会话删除事件', () => {
      const sessionId = service.createSession('Session 1');
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      service.deleteSession(sessionId);

      expect(eventSpy).toHaveBeenCalledWith('chat:session:deleted', expect.objectContaining({
        sessionId,
      }));
    });
  });
});

