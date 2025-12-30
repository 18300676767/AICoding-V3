"use strict";
/**
 * Session 持久化服务单元测试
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
const session_persistence_service_1 = require("../../../../src/features/session/services/session-persistence-service");
const session_state_service_1 = require("../../../../src/features/session/services/session-state-service");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
describe('SessionPersistenceService', () => {
    let service;
    let mockContext;
    let tempDir;
    beforeEach(() => {
        const eventBus = new event_bus_1.EventBus();
        const injector = new dependency_injector_1.DependencyInjector();
        const registry = new module_registry_1.ModuleRegistry();
        // 创建临时目录
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'session-test-'));
        // Mock extensionContext
        const mockExtensionContext = {
            globalStorageUri: {
                fsPath: tempDir,
            },
        };
        mockContext = {
            eventBus,
            injector,
            registry,
            vscode: vscode,
            extensionContext: mockExtensionContext,
        };
        injector.setContext(mockContext);
        service = new session_persistence_service_1.SessionPersistenceService(mockContext);
    });
    afterEach(() => {
        // 清理临时目录
        if (fs.existsSync(tempDir)) {
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
        service.dispose();
    });
    describe('saveSessions', () => {
        it('应该能够保存 Session 数据', async () => {
            const sessions = [
                {
                    id: 'session-1',
                    name: 'Session 1',
                    status: session_state_service_1.SessionStatus.ACTIVE,
                    createdAt: new Date().toISOString(),
                    lastActiveAt: new Date().toISOString(),
                },
                {
                    id: 'session-2',
                    name: 'Session 2',
                    status: session_state_service_1.SessionStatus.INACTIVE,
                    createdAt: new Date().toISOString(),
                    lastActiveAt: new Date().toISOString(),
                },
            ];
            await service.saveSessions(sessions, 'session-1');
            // 验证文件已创建
            const storagePath = path.join(tempDir, 'sessions.json');
            expect(fs.existsSync(storagePath)).toBe(true);
            // 验证文件内容
            const content = fs.readFileSync(storagePath, 'utf-8');
            const data = JSON.parse(content);
            expect(data.sessions).toHaveLength(2);
            expect(data.activeSessionId).toBe('session-1');
        });
        it('应该发送保存成功事件', async () => {
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            const sessions = [];
            await service.saveSessions(sessions, null);
            expect(eventSpy).toHaveBeenCalledWith('session:persistence:saved', expect.objectContaining({
                sessionCount: 0,
            }));
        });
        it('应该在存储路径不可用时静默失败', async () => {
            const serviceWithoutPath = new session_persistence_service_1.SessionPersistenceService({
                ...mockContext,
                extensionContext: undefined,
            });
            const sessions = [];
            await expect(serviceWithoutPath.saveSessions(sessions, null)).resolves.not.toThrow();
        });
    });
    describe('loadSessions', () => {
        it('应该能够加载 Session 数据', async () => {
            const sessions = [
                {
                    id: 'session-1',
                    name: 'Session 1',
                    status: session_state_service_1.SessionStatus.ACTIVE,
                    createdAt: new Date().toISOString(),
                    lastActiveAt: new Date().toISOString(),
                },
            ];
            // 先保存
            await service.saveSessions(sessions, 'session-1');
            // 创建新服务实例来加载
            const newService = new session_persistence_service_1.SessionPersistenceService(mockContext);
            const result = await newService.loadSessions();
            expect(result.sessions).toHaveLength(1);
            expect(result.sessions[0].id).toBe('session-1');
            expect(result.activeSessionId).toBe('session-1');
            newService.dispose();
        });
        it('应该在文件不存在时返回空数据', async () => {
            const result = await service.loadSessions();
            expect(result.sessions).toHaveLength(0);
            expect(result.activeSessionId).toBeNull();
        });
        it('应该在文件格式无效时返回空数据', async () => {
            const storagePath = path.join(tempDir, 'sessions.json');
            fs.writeFileSync(storagePath, 'invalid json', 'utf-8');
            const result = await service.loadSessions();
            expect(result.sessions).toHaveLength(0);
        });
        it('应该发送加载成功事件', async () => {
            const sessions = [
                {
                    id: 'session-1',
                    name: 'Session 1',
                    status: session_state_service_1.SessionStatus.ACTIVE,
                    createdAt: new Date().toISOString(),
                    lastActiveAt: new Date().toISOString(),
                },
            ];
            await service.saveSessions(sessions, 'session-1');
            const eventSpy = jest.spyOn(mockContext.eventBus, 'emit');
            await service.loadSessions();
            expect(eventSpy).toHaveBeenCalledWith('session:persistence:loaded', expect.objectContaining({
                sessionCount: 1,
            }));
        });
        it('应该在存储路径不可用时返回空数据', async () => {
            const serviceWithoutPath = new session_persistence_service_1.SessionPersistenceService({
                ...mockContext,
                extensionContext: undefined,
            });
            const result = await serviceWithoutPath.loadSessions();
            expect(result.sessions).toHaveLength(0);
            expect(result.activeSessionId).toBeNull();
            serviceWithoutPath.dispose();
        });
    });
    describe('deletePersistedData', () => {
        it('应该能够删除持久化数据', async () => {
            const sessions = [
                {
                    id: 'session-1',
                    name: 'Session 1',
                    status: session_state_service_1.SessionStatus.ACTIVE,
                    createdAt: new Date().toISOString(),
                    lastActiveAt: new Date().toISOString(),
                },
            ];
            await service.saveSessions(sessions, 'session-1');
            const storagePath = path.join(tempDir, 'sessions.json');
            expect(fs.existsSync(storagePath)).toBe(true);
            await service.deletePersistedData();
            expect(fs.existsSync(storagePath)).toBe(false);
        });
        it('应该在文件不存在时不抛出错误', async () => {
            await expect(service.deletePersistedData()).resolves.not.toThrow();
        });
    });
    describe('dispose', () => {
        it('应该清理自动保存定时器', () => {
            const service = new session_persistence_service_1.SessionPersistenceService(mockContext);
            service.dispose();
            // 验证没有抛出错误
            expect(() => service.dispose()).not.toThrow();
        });
    });
});
//# sourceMappingURL=session-persistence-service.test.js.map