"use strict";
/**
 * Chat 状态服务单元测试
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const chat_state_service_1 = require("../../../../src/features/chat/services/chat-state-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('ChatStateService', () => {
    let service;
    let mockContext;
    beforeEach(() => {
        const eventBus = new event_bus_1.EventBus();
        const injector = new dependency_injector_1.DependencyInjector();
        const registry = new module_registry_1.ModuleRegistry();
        mockContext = {
            eventBus,
            injector,
            registry,
            vscode: vscode,
        };
        injector.setContext(mockContext);
        service = new chat_state_service_1.ChatStateService(mockContext);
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
            const message = {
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
            const message = {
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
            const message = {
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
            const message1 = {
                id: 'msg-1',
                role: 'user',
                content: 'Hello',
                timestamp: Date.now(),
            };
            const message2 = {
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
//# sourceMappingURL=chat-state-service.test.js.map