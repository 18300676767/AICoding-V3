/**
 * 消息序列化器
 * 
 * 负责消息的序列化和反序列化
 */

import { Message, BaseMessage } from './types';

/**
 * 消息序列化器类
 */
export class MessageSerializer {
  /**
   * 序列化消息为 JSON 字符串
   * @param message 消息对象
   * @returns JSON 字符串
   */
  serialize(message: Message): string {
    try {
      return JSON.stringify(message);
    } catch (error) {
      throw new Error(`Failed to serialize message: ${error}`);
    }
  }

  /**
   * 反序列化 JSON 字符串为消息对象
   * @param json JSON 字符串
   * @returns 消息对象
   */
  deserialize<T extends Message = Message>(json: string): T {
    try {
      const parsed = JSON.parse(json);
      
      // 验证基本结构
      if (!parsed.id || !parsed.type || !parsed.timestamp) {
        throw new Error('Invalid message format: missing required fields');
      }
      
      return parsed as T;
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(`Invalid JSON format: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * 序列化消息为 Buffer（用于 WebSocket 二进制传输）
   * @param message 消息对象
   * @returns Buffer
   */
  serializeToBuffer(message: Message): Buffer {
    const json = this.serialize(message);
    return Buffer.from(json, 'utf-8');
  }

  /**
   * 从 Buffer 反序列化消息
   * @param buffer Buffer
   * @returns 消息对象
   */
  deserializeFromBuffer<T extends Message = Message>(buffer: Buffer): T {
    const json = buffer.toString('utf-8');
    return this.deserialize<T>(json);
  }

  /**
   * 创建基础消息
   * @param type 消息类型
   * @param data 消息数据
   * @param traceId 追踪 ID
   * @returns 基础消息对象
   */
  createBaseMessage(
    type: string,
    data?: any,
    traceId?: string
  ): BaseMessage {
    return {
      id: this.generateMessageId(),
      type,
      timestamp: Date.now(),
      traceId,
    };
  }

  /**
   * 生成消息 ID
   * @returns 消息 ID
   */
  private generateMessageId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

