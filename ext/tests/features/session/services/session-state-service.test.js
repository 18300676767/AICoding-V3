"use strict";
/**
 * Session 状态服务单元测试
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
const session_state_service_1 = require("../../../../src/features/session/services/session-state-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('SessionStateService', () => {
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
        service = new session_state_service_1.SessionStateService(mockContext);
    });
    describe('createSession', () => {
        it('应该能够创建新 Session', () => {
            const sessionId = service.createSession('Test Session', '/path/to/workspace');
            expect(sessionId).toBeDefined();
            expect(typeof sessionId).toBe('string');
            const session = service.getSession(sessionId);
            expect(session).toBeDefined();
            expect(session?.name).toBe('Test Session');
            expect(session?.status).toBe(session_state_service_1.SessionStatus.ACTIVE);
            expect(session?.workspaceRoot).toBe('/path/to/workspace');
        });
        it('应该发送 Session 创建事件', () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            const sessionId = service.createSession('Test Session');
            expect(eventSpy).toHaveBeenCalledWith('session:created', expect.objectContaining({
                sessionId,
                session: expect.objectContaining({
                    name: 'Test Session',
                }),
            }));
        });
        it('应该自动设置为活跃 Session', () => {
            const sessionId = service.createSession('Test Session');
            const activeSession = service.getActiveSession();
            expect(activeSession).toBeDefined();
            expect(activeSession?.id).toBe(sessionId);
        });
    });
    describe('getSession', () => {
        it('应该能够获取 Session', () => {
            const sessionId = service.createSession('Test Session');
            const session = service.getSession(sessionId);
            expect(session).toBeDefined();
            expect(session?.name).toBe('Test Session');
        });
        it('应该在 Session 不存在时返回 undefined', () => {
            const session = service.getSession('non-existent-session');
            expect(session).toBeUndefined();
        });
    });
    describe('getAllSessions', () => {
        it('应该返回所有 Session', () => {
            service.createSession('Session 1');
            service.createSession('Session 2');
            service.createSession('Session 3');
            const sessions = service.getAllSessions();
            expect(sessions).toHaveLength(3);
        });
        it('应该在没有任何 Session 时返回空数组', () => {
            const sessions = service.getAllSessions();
            expect(sessions).toHaveLength(0);
        });
    });
    describe('getActiveSession', () => {
        it('应该返回活跃 Session', () => {
            const sessionId = service.createSession('Active Session');
            const activeSession = service.getActiveSession();
            expect(activeSession).toBeDefined();
            expect(activeSession?.id).toBe(sessionId);
        });
        it('应该在没有任何活跃 Session 时返回 undefined', () => {
            const activeSession = service.getActiveSession();
            expect(activeSession).toBeUndefined();
        });
    });
    describe('setActiveSession', () => {
        it('应该能够设置活跃 Session', () => {
            const sessionId1 = service.createSession('Session 1');
            const sessionId2 = service.createSession('Session 2');
            service.setActiveSession(sessionId2);
            const activeSession = service.getActiveSession();
            expect(activeSession?.id).toBe(sessionId2);
        });
        it('应该更新之前活跃 Session 的状态', () => {
            const sessionId1 = service.createSession('Session 1');
            const sessionId2 = service.createSession('Session 2');
            service.setActiveSession(sessionId2);
            const session1 = service.getSession(sessionId1);
            expect(session1?.status).toBe(session_state_service_1.SessionStatus.INACTIVE);
        });
        it('应该在 Session 不存在时抛出错误', () => {
            expect(() => {
                service.setActiveSession('non-existent-session');
            }).toThrow('Session non-existent-session not found');
        });
        it('应该发送 Session 激活事件', () => {
            const sessionId = service.createSession('Test Session');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            service.setActiveSession(sessionId);
            expect(eventSpy).toHaveBeenCalledWith('session:activated', expect.objectContaining({
                sessionId,
            }));
        });
    });
    describe('updateSession', () => {
        it('应该能够更新 Session', () => {
            const sessionId = service.createSession('Test Session');
            const session = service.getSession(sessionId);
            session.name = 'Updated Session';
            service.updateSession(session);
            const updated = service.getSession(sessionId);
            expect(updated?.name).toBe('Updated Session');
        });
        it('应该更新最后活动时间', () => {
            const sessionId = service.createSession('Test Session');
            const session = service.getSession(sessionId);
            const originalTime = session.lastActiveAt;
            // 等待一小段时间
            return new Promise(resolve => {
                setTimeout(() => {
                    service.updateSession(session);
                    const updated = service.getSession(sessionId);
                    expect(updated?.lastActiveAt).not.toBe(originalTime);
                    resolve(undefined);
                }, 10);
            });
        });
        it('应该发送 Session 更新事件', () => {
            const sessionId = service.createSession('Test Session');
            const session = service.getSession(sessionId);
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            service.updateSession(session);
            expect(eventSpy).toHaveBeenCalledWith('session:updated', expect.objectContaining({
                sessionId,
            }));
        });
    });
    describe('updateSessionMetadata', () => {
        it('应该能够更新 Session 元数据', () => {
            const sessionId = service.createSession('Test Session');
            service.updateSessionMetadata(sessionId, {
                name: 'Updated Session',
                metadata: { key: 'value' },
            });
            const session = service.getSession(sessionId);
            expect(session?.name).toBe('Updated Session');
            expect(session?.metadata).toEqual({ key: 'value' });
        });
        it('应该在 Session 不存在时抛出错误', () => {
            expect(() => {
                service.updateSessionMetadata('non-existent-session', { name: 'Updated' });
            }).toThrow('Session non-existent-session not found');
        });
    });
    describe('closeSession', () => {
        it('应该能够关闭 Session', () => {
            const sessionId = service.createSession('Test Session');
            service.closeSession(sessionId);
            const session = service.getSession(sessionId);
            expect(session?.status).toBe(session_state_service_1.SessionStatus.CLOSED);
        });
        it('应该清除活跃 Session（如果关闭的是活跃 Session）', () => {
            const sessionId = service.createSession('Test Session');
            service.closeSession(sessionId);
            const activeSession = service.getActiveSession();
            expect(activeSession).toBeUndefined();
        });
        it('应该发送 Session 关闭事件', () => {
            const sessionId = service.createSession('Test Session');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            service.closeSession(sessionId);
            expect(eventSpy).toHaveBeenCalledWith('session:closed', expect.objectContaining({
                sessionId,
            }));
        });
    });
    describe('deleteSession', () => {
        it('应该能够删除 Session', () => {
            const sessionId = service.createSession('Test Session');
            service.deleteSession(sessionId);
            const session = service.getSession(sessionId);
            expect(session).toBeUndefined();
        });
        it('应该清除活跃 Session（如果删除的是活跃 Session）', () => {
            const sessionId = service.createSession('Test Session');
            service.deleteSession(sessionId);
            const activeSession = service.getActiveSession();
            expect(activeSession).toBeUndefined();
        });
        it('应该发送 Session 删除事件', () => {
            const sessionId = service.createSession('Test Session');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            service.deleteSession(sessionId);
            expect(eventSpy).toHaveBeenCalledWith('session:deleted', expect.objectContaining({
                sessionId,
            }));
        });
    });
});
//# sourceMappingURL=session-state-service.test.js.map