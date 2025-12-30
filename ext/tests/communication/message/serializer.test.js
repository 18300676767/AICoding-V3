"use strict";
/**
 * 消息序列化器单元测试
 */
Object.defineProperty(exports, "__esModule", { value: true });
const serializer_1 = require("../../../src/communication/message/serializer");
const types_1 = require("../../../src/communication/message/types");
describe('MessageSerializer', () => {
    let serializer;
    beforeEach(() => {
        serializer = new serializer_1.MessageSerializer();
    });
    describe('serialize/deserialize', () => {
        it('应该能够序列化和反序列化基本请求消息', () => {
            const message = {
                id: 'test-id-1',
                type: types_1.MessageType.REQUEST,
                timestamp: Date.now(),
                data: { text: 'Hello' },
                service: 'local-service',
                endpoint: '/test',
            };
            const serialized = serializer.serialize(message);
            expect(typeof serialized).toBe('string');
            const deserialized = serializer.deserialize(serialized);
            expect(deserialized.id).toBe(message.id);
            expect(deserialized.type).toBe(message.type);
            expect(deserialized.data).toEqual(message.data);
        });
        it('应该能够序列化和反序列化响应消息', () => {
            const message = {
                id: 'test-id-2',
                type: types_1.MessageType.RESPONSE,
                timestamp: Date.now(),
                data: { result: 'success' },
                success: true,
            };
            const serialized = serializer.serialize(message);
            const deserialized = serializer.deserialize(serialized);
            expect(deserialized.id).toBe(message.id);
            expect(deserialized.type).toBe(message.type);
            expect(deserialized.success).toBe(true);
            expect(deserialized.data).toEqual(message.data);
        });
        it('应该能够序列化和反序列化复杂消息', () => {
            const message = {
                id: 'test-id-3',
                type: types_1.MessageType.TOOL_EXECUTE,
                timestamp: Date.now(),
                data: {
                    toolName: 'test-tool',
                    params: {
                        items: [
                            { id: '1', content: 'Task 1', status: 'pending' },
                            { id: '2', content: 'Task 2', status: 'completed' },
                        ],
                    },
                },
                service: 'local-service',
                endpoint: '/tools/execute',
            };
            const serialized = serializer.serialize(message);
            const deserialized = serializer.deserialize(serialized);
            expect(deserialized.type).toBe(message.type);
            expect(deserialized.data).toEqual(message.data);
        });
        it('应该在反序列化无效 JSON 时抛出错误', () => {
            expect(() => {
                serializer.deserialize('invalid json');
            }).toThrow();
        });
        it('应该在反序列化缺少必需字段的消息时抛出错误', () => {
            const invalidJson = JSON.stringify({ type: 'test' }); // 缺少 id 和 timestamp
            expect(() => {
                serializer.deserialize(invalidJson);
            }).toThrow();
        });
        it('应该能够处理空数据消息', () => {
            const message = {
                id: 'test-id-4',
                type: types_1.MessageType.REQUEST,
                timestamp: Date.now(),
                data: {},
                service: 'local-service',
                endpoint: '/test',
            };
            const serialized = serializer.serialize(message);
            const deserialized = serializer.deserialize(serialized);
            expect(deserialized.id).toBe(message.id);
            expect(deserialized.data).toEqual({});
        });
    });
    describe('serializeToBuffer/deserializeFromBuffer', () => {
        it('应该能够序列化和反序列化 Buffer', () => {
            const message = {
                id: 'test-id-5',
                type: types_1.MessageType.REQUEST,
                timestamp: Date.now(),
                data: { text: 'test data' },
                service: 'local-service',
                endpoint: '/test',
            };
            const buffer = serializer.serializeToBuffer(message);
            // 在 Node.js 环境中，Buffer 是全局可用的
            const BufferClass = typeof Buffer !== 'undefined' ? Buffer : require('buffer').Buffer;
            expect(BufferClass.isBuffer(buffer)).toBe(true);
            const deserialized = serializer.deserializeFromBuffer(buffer);
            expect(deserialized.id).toBe(message.id);
            expect(deserialized.data).toEqual(message.data);
        });
        it('应该能够处理空 Buffer', () => {
            const BufferClass = typeof Buffer !== 'undefined' ? Buffer : require('buffer').Buffer;
            const emptyBuffer = BufferClass.alloc(0);
            expect(() => {
                serializer.deserializeFromBuffer(emptyBuffer);
            }).toThrow();
        });
    });
    describe('createBaseMessage', () => {
        it('应该能够创建基础消息', () => {
            const message = serializer.createBaseMessage(types_1.MessageType.EVENT, { test: 'data' }, 'trace-123');
            expect(message.id).toBeDefined();
            expect(message.type).toBe(types_1.MessageType.EVENT);
            expect(message.timestamp).toBeGreaterThan(0);
            expect(message.traceId).toBe('trace-123');
        });
        it('应该能够生成唯一的消息 ID', () => {
            const message1 = serializer.createBaseMessage(types_1.MessageType.EVENT);
            const message2 = serializer.createBaseMessage(types_1.MessageType.EVENT);
            expect(message1.id).not.toBe(message2.id);
        });
    });
});
//# sourceMappingURL=serializer.test.js.map