/**
 * Chat 流式服务单元测试
 */

import { ChatStreamService } from '../../../../src/features/chat/services/chat-stream-service';
import { ModuleContext } from '../../../../src/core/types';
import { EventBus } from '../../../../src/core/event-bus';
import { DependencyInjector } from '../../../../src/core/dependency-injector';
import { ModuleRegistry } from '../../../../src/core/module-registry';
import { LocalServiceClient } from '../../../../src/communication/local-service/client';
import * as vscode from 'vscode';

describe('ChatStreamService', () => {
  let service: ChatStreamService;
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
      vscode: vscode,
    };

    injector.setContext(mockContext);

    // Mock Local Service Client
    mockLocalServiceClient = {
      chatStream: jest.fn(),
    } as any;

    injector.register('local-service-client', mockLocalServiceClient);

    service = new ChatStreamService(mockContext);
  });

  describe('startStream', () => {
    it('应该能够启动流式响应', async () => {
      const mockStream = {
        on: jest.fn((event: string, callback: Function) => {
          if (event === 'data') {
            setTimeout(() => callback('chunk1'), 10);
            setTimeout(() => callback('chunk2'), 20);
          }
          return mockStream;
        }),
        close: jest.fn(),
      };

      mockLocalServiceClient.chatStream.mockResolvedValue(mockStream as any);

      const result = await service.startStream('session-1', {
        message: 'Hello',
      });

      expect(result).toBeDefined();
      expect(mockLocalServiceClient.chatStream).toHaveBeenCalled();
    });

    it('应该发送流式响应开始事件', async () => {
      const mockStream = {
        on: jest.fn(),
        close: jest.fn(),
      };

      mockLocalServiceClient.chatStream.mockResolvedValue(mockStream as any);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.startStream('session-1', {
        message: 'Hello',
      });

      expect(eventSpy).toHaveBeenCalledWith('chat:stream:started', expect.objectContaining({
        sessionId: 'session-1',
      }));
    });

    it('应该处理流式数据块', async () => {
      const chunks: string[] = [];
      const mockStream = {
        on: jest.fn((event: string, callback: Function) => {
          if (event === 'data') {
            setTimeout(() => {
              chunks.push('chunk1');
              callback('chunk1');
            }, 10);
          }
          return mockStream;
        }),
        close: jest.fn(),
      };

      mockLocalServiceClient.chatStream.mockResolvedValue(mockStream as any);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.startStream('session-1', {
        message: 'Hello',
      });

      // 等待数据块处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(eventSpy).toHaveBeenCalledWith('chat:stream:chunk', expect.objectContaining({
        sessionId: 'session-1',
      }));
    });

    it('应该在流结束时发送完成事件', async () => {
      const mockStream = {
        on: jest.fn((event: string, callback: Function) => {
          if (event === 'end') {
            setTimeout(() => callback(), 10);
          }
          return mockStream;
        }),
        close: jest.fn(),
      };

      mockLocalServiceClient.chatStream.mockResolvedValue(mockStream as any);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.startStream('session-1', {
        message: 'Hello',
      });

      // 等待流结束
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(eventSpy).toHaveBeenCalledWith('chat:stream:ended', expect.objectContaining({
        sessionId: 'session-1',
      }));
    });

    it('应该处理流错误', async () => {
      const mockStream = {
        on: jest.fn((event: string, callback: Function) => {
          if (event === 'error') {
            setTimeout(() => callback(new Error('Stream error')), 10);
          }
          return mockStream;
        }),
        close: jest.fn(),
      };

      mockLocalServiceClient.chatStream.mockResolvedValue(mockStream as any);
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      await service.startStream('session-1', {
        message: 'Hello',
      });

      // 等待错误处理
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(eventSpy).toHaveBeenCalledWith('chat:stream:error', expect.objectContaining({
        sessionId: 'session-1',
      }));
    });
  });

  describe('appendChunk', () => {
    it('应该能够追加数据块', () => {
      service.appendChunk('session-1', 'chunk1');
      service.appendChunk('session-1', 'chunk2');

      const content = service.getStreamContent('session-1');
      expect(content).toBe('chunk1chunk2');
    });

    it('应该发送数据块追加事件', () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      service.appendChunk('session-1', 'chunk1');

      expect(eventSpy).toHaveBeenCalledWith('chat:stream:chunk', expect.objectContaining({
        sessionId: 'session-1',
        chunk: 'chunk1',
      }));
    });
  });

  describe('getStreamContent', () => {
    it('应该能够获取流式内容', () => {
      service.appendChunk('session-1', 'Hello');
      service.appendChunk('session-1', ' World');

      const content = service.getStreamContent('session-1');
      expect(content).toBe('Hello World');
    });

    it('应该在流不存在时返回空字符串', () => {
      const content = service.getStreamContent('non-existent-session');
      expect(content).toBe('');
    });
  });

  describe('stopStream', () => {
    it('应该能够停止流式响应', async () => {
      const mockStream = {
        on: jest.fn(),
        close: jest.fn(),
      };

      mockLocalServiceClient.chatStream.mockResolvedValue(mockStream as any);
      await service.startStream('session-1', { message: 'Hello' });

      service.stopStream('session-1');

      expect(mockStream.close).toHaveBeenCalled();
    });

    it('应该发送流停止事件', () => {
      const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');

      service.stopStream('session-1');

      expect(eventSpy).toHaveBeenCalledWith('chat:stream:stopped', expect.objectContaining({
        sessionId: 'session-1',
      }));
    });
  });
});

