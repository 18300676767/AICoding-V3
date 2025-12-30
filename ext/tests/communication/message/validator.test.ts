/**
 * 消息验证器单元测试
 */

import { MessageValidator } from '../../../src/communication/message/validator';
import { Message, MessageType, RequestMessage, ResponseMessage, ErrorMessage, EventMessage, StreamMessage } from '../../../src/communication/message/types';

describe('MessageValidator', () => {
  let validator: MessageValidator;

  beforeEach(() => {
    validator = new MessageValidator();
  });

  describe('validate', () => {
    it('应该验证有效的请求消息', () => {
      const message: RequestMessage = {
        id: 'test-id-1',
        type: MessageType.REQUEST,
        timestamp: Date.now(),
        data: { text: 'Hello' },
        service: 'local-service',
        endpoint: '/test',
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(true);
      expect(result.errors).toBeUndefined();
    });

    it('应该验证有效的响应消息', () => {
      const message: ResponseMessage = {
        id: 'test-id-2',
        type: MessageType.RESPONSE,
        timestamp: Date.now(),
        data: { result: 'success' },
        success: true,
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(true);
    });

    it('应该拒绝非对象消息', () => {
      const result = validator.validate(null as any);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors?.some(e => e.includes('object'))).toBe(true);
    });

    it('应该拒绝缺少 id 的消息', () => {
      const message: any = {
        type: MessageType.REQUEST,
        timestamp: Date.now(),
        data: { text: 'Hello' },
        service: 'local-service',
        endpoint: '/test',
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors?.some(e => e.includes('id'))).toBe(true);
    });

    it('应该拒绝缺少 type 的消息', () => {
      const message: any = {
        id: 'test-id',
        timestamp: Date.now(),
        data: { text: 'Hello' },
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors?.some(e => e.includes('type'))).toBe(true);
    });

    it('应该拒绝缺少 timestamp 的消息', () => {
      const message: any = {
        id: 'test-id',
        type: MessageType.REQUEST,
        data: { text: 'Hello' },
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors?.some(e => e.includes('timestamp'))).toBe(true);
    });

    it('应该验证请求消息的必需字段', () => {
      const message: any = {
        id: 'test-id',
        type: MessageType.REQUEST,
        timestamp: Date.now(),
        // 缺少 data, service, endpoint
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
    });

    it('应该验证响应消息的必需字段', () => {
      const message: any = {
        id: 'test-id',
        type: MessageType.RESPONSE,
        timestamp: Date.now(),
        // 缺少 success
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(false);
    });

    it('应该验证失败响应必须有 error 字段', () => {
      const message: ResponseMessage = {
        id: 'test-id',
        type: MessageType.RESPONSE,
        timestamp: Date.now(),
        data: {},
        success: false,
        // 缺少 error
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
    });

    it('应该验证错误消息格式', () => {
      const message: ErrorMessage = {
        id: 'test-id',
        type: MessageType.ERROR,
        timestamp: Date.now(),
        code: 'ERROR_CODE',
        message: 'Error message',
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(true);
    });

    it('应该验证事件消息格式', () => {
      const message: EventMessage = {
        id: 'test-id',
        type: MessageType.EVENT,
        timestamp: Date.now(),
        event: 'test-event',
        payload: { data: 'test' },
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(true);
    });

    it('应该验证流式消息格式', () => {
      const message: StreamMessage = {
        id: 'test-id',
        type: MessageType.CHAT_STREAM,
        timestamp: Date.now(),
        content: 'chunk',
        done: false,
      };

      const result = validator.validate(message);
      expect(result.valid).toBe(true);
    });
  });

  describe('isValidMessageId', () => {
    it('应该验证有效的消息 ID', () => {
      expect(validator.isValidMessageId('test-id-123')).toBe(true);
      expect(validator.isValidMessageId('')).toBe(false);
      expect(validator.isValidMessageId(null as any)).toBe(false);
    });
  });

  describe('isValidTimestamp', () => {
    it('应该验证有效的时间戳', () => {
      expect(validator.isValidTimestamp(Date.now())).toBe(true);
      expect(validator.isValidTimestamp(Date.now() - 1000)).toBe(true);
      expect(validator.isValidTimestamp(Date.now() + 30000)).toBe(true); // 30秒内
      expect(validator.isValidTimestamp(0)).toBe(false);
      expect(validator.isValidTimestamp(-1)).toBe(false);
      expect(validator.isValidTimestamp(Date.now() + 120000)).toBe(false); // 超过1分钟
    });
  });
});

