/**
 * 消息验证器
 * 
 * 验证消息格式和内容
 */

import { Message, MessageType, MessageValidationResult, RequestMessage, ResponseMessage, ErrorMessage, EventMessage, StreamMessage } from './types';

/**
 * 消息验证器类
 */
export class MessageValidator {
  /**
   * 验证消息
   * @param message 消息对象
   * @returns 验证结果
   */
  validate(message: any): MessageValidationResult {
    const errors: string[] = [];

    // 验证基本结构
    if (!message || typeof message !== 'object') {
      return {
        valid: false,
        errors: ['Message must be an object'],
      };
    }

    // 验证必需字段
    if (!message.id || typeof message.id !== 'string') {
      errors.push('Message must have a valid "id" field');
    }

    if (!message.type || typeof message.type !== 'string') {
      errors.push('Message must have a valid "type" field');
    }

    if (!message.timestamp || typeof message.timestamp !== 'number') {
      errors.push('Message must have a valid "timestamp" field');
    }

    // 验证特定类型的消息
    if (message.type) {
      const typeErrors = this.validateMessageType(message);
      errors.push(...typeErrors);
    }

    return {
      valid: errors.length === 0,
      errors: errors.length > 0 ? errors : undefined,
    };
  }

  /**
   * 验证特定类型的消息
   * @param message 消息对象
   * @returns 错误列表
   */
  private validateMessageType(message: any): string[] {
    const errors: string[] = [];

    switch (message.type) {
      case MessageType.REQUEST:
      case MessageType.CHAT_REQUEST:
      case MessageType.TOOL_EXECUTE:
        errors.push(...this.validateRequestMessage(message));
        break;

      case MessageType.RESPONSE:
      case MessageType.CHAT_RESPONSE:
      case MessageType.TOOL_RESULT:
        errors.push(...this.validateResponseMessage(message));
        break;

      case MessageType.ERROR:
        errors.push(...this.validateErrorMessage(message));
        break;

      case MessageType.EVENT:
        errors.push(...this.validateEventMessage(message));
        break;

      case MessageType.CHAT_STREAM:
        errors.push(...this.validateStreamMessage(message));
        break;
    }

    return errors;
  }

  /**
   * 验证请求消息
   */
  private validateRequestMessage(message: any): string[] {
    const errors: string[] = [];
    const req = message as RequestMessage;

    if (!req.data) {
      errors.push('Request message must have "data" field');
    }

    if (!req.service || !['local-service', 'remote-service'].includes(req.service)) {
      errors.push('Request message must have valid "service" field');
    }

    if (!req.endpoint || typeof req.endpoint !== 'string') {
      errors.push('Request message must have valid "endpoint" field');
    }

    return errors;
  }

  /**
   * 验证响应消息
   */
  private validateResponseMessage(message: any): string[] {
    const errors: string[] = [];
    const res = message as ResponseMessage;

    if (typeof res.success !== 'boolean') {
      errors.push('Response message must have "success" field');
    }

    if (!res.success && !res.error) {
      errors.push('Failed response message must have "error" field');
    }

    if (res.error) {
      if (!res.error.code || typeof res.error.code !== 'string') {
        errors.push('Error must have valid "code" field');
      }
      if (!res.error.message || typeof res.error.message !== 'string') {
        errors.push('Error must have valid "message" field');
      }
    }

    return errors;
  }

  /**
   * 验证错误消息
   */
  private validateErrorMessage(message: any): string[] {
    const errors: string[] = [];
    const err = message as ErrorMessage;

    if (!err.code || typeof err.code !== 'string') {
      errors.push('Error message must have valid "code" field');
    }

    if (!err.message || typeof err.message !== 'string') {
      errors.push('Error message must have valid "message" field');
    }

    return errors;
  }

  /**
   * 验证事件消息
   */
  private validateEventMessage(message: any): string[] {
    const errors: string[] = [];
    const evt = message as EventMessage;

    if (!evt.event || typeof evt.event !== 'string') {
      errors.push('Event message must have valid "event" field');
    }

    if (evt.payload === undefined) {
      errors.push('Event message must have "payload" field');
    }

    return errors;
  }

  /**
   * 验证流式消息
   */
  private validateStreamMessage(message: any): string[] {
    const errors: string[] = [];
    const stream = message as StreamMessage;

    if (stream.content === undefined) {
      errors.push('Stream message must have "content" field');
    }

    if (typeof stream.done !== 'boolean') {
      errors.push('Stream message must have "done" field');
    }

    return errors;
  }

  /**
   * 验证消息 ID 格式
   * @param id 消息 ID
   * @returns 是否有效
   */
  isValidMessageId(id: string): boolean {
    return typeof id === 'string' && id.length > 0;
  }

  /**
   * 验证时间戳
   * @param timestamp 时间戳
   * @returns 是否有效
   */
  isValidTimestamp(timestamp: number): boolean {
    return typeof timestamp === 'number' && timestamp > 0 && timestamp <= Date.now() + 60000; // 允许1分钟误差
  }
}

