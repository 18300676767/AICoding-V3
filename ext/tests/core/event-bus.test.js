"use strict";
/**
 * 事件总线单元测试
 */
Object.defineProperty(exports, "__esModule", { value: true });
const event_bus_1 = require("../../src/core/event-bus");
describe('EventBus', () => {
    let eventBus;
    beforeEach(() => {
        eventBus = new event_bus_1.EventBus();
    });
    afterEach(() => {
        eventBus.clear();
    });
    describe('on/emit', () => {
        it('应该能够订阅和触发事件', () => {
            const handler = jest.fn();
            eventBus.on('test', handler);
            eventBus.emit('test', 'arg1', 'arg2');
            expect(handler).toHaveBeenCalledWith('arg1', 'arg2');
            expect(handler).toHaveBeenCalledTimes(1);
        });
        it('应该支持多个处理器', () => {
            const handler1 = jest.fn();
            const handler2 = jest.fn();
            eventBus.on('test', handler1);
            eventBus.on('test', handler2);
            eventBus.emit('test');
            expect(handler1).toHaveBeenCalledTimes(1);
            expect(handler2).toHaveBeenCalledTimes(1);
        });
        it('应该在没有处理器时返回 false', () => {
            const result = eventBus.emit('test');
            expect(result).toBe(false);
        });
    });
    describe('once', () => {
        it('应该只触发一次', () => {
            const handler = jest.fn();
            eventBus.once('test', handler);
            eventBus.emit('test');
            eventBus.emit('test');
            expect(handler).toHaveBeenCalledTimes(1);
        });
    });
    describe('off', () => {
        it('应该能够取消订阅', () => {
            const handler = jest.fn();
            eventBus.on('test', handler);
            eventBus.off('test', handler);
            eventBus.emit('test');
            expect(handler).not.toHaveBeenCalled();
        });
        it('应该能够移除所有处理器', () => {
            const handler1 = jest.fn();
            const handler2 = jest.fn();
            eventBus.on('test', handler1);
            eventBus.on('test', handler2);
            eventBus.off('test');
            eventBus.emit('test');
            expect(handler1).not.toHaveBeenCalled();
            expect(handler2).not.toHaveBeenCalled();
        });
    });
    describe('emitAsync', () => {
        it('应该支持异步处理器', async () => {
            const handler = jest.fn().mockResolvedValue(undefined);
            eventBus.on('test', handler);
            const result = await eventBus.emitAsync('test');
            expect(handler).toHaveBeenCalledTimes(1);
            expect(result).toBe(true);
        });
        it('应该等待所有异步处理器完成', async () => {
            const results = [];
            const handler1 = jest.fn().mockImplementation(async () => {
                await new Promise(resolve => setTimeout(resolve, 10));
                results.push(1);
            });
            const handler2 = jest.fn().mockImplementation(async () => {
                await new Promise(resolve => setTimeout(resolve, 5));
                results.push(2);
            });
            eventBus.on('test', handler1);
            eventBus.on('test', handler2);
            await eventBus.emitAsync('test');
            expect(results).toEqual([2, 1]); // 按完成顺序
        });
    });
    describe('listenerCount', () => {
        it('应该返回正确的监听器数量', () => {
            eventBus.on('test', () => { });
            eventBus.on('test', () => { });
            eventBus.once('test', () => { });
            expect(eventBus.listenerCount('test')).toBe(3);
        });
    });
    describe('eventNames', () => {
        it('应该返回所有事件名称', () => {
            eventBus.on('event1', () => { });
            eventBus.on('event2', () => { });
            eventBus.once('event3', () => { });
            const names = eventBus.eventNames();
            expect(names).toContain('event1');
            expect(names).toContain('event2');
            expect(names).toContain('event3');
        });
    });
});
//# sourceMappingURL=event-bus.test.js.map