"use strict";
/**
 * 命令验证器单元测试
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
const command_validator_1 = require("../../../../src/features/command/services/command-validator");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
describe('CommandValidator', () => {
    let validator;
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
        validator = new command_validator_1.CommandValidator(mockContext);
    });
    describe('validate', () => {
        it('应该验证有效的 Shell 命令', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'ls',
                args: ['-la'],
            };
            const result = validator.validate(command);
            expect(result.valid).toBe(true);
            expect(result.errors).toBeUndefined();
        });
        it('应该验证有效的 VS Code 命令', () => {
            const command = {
                type: command_validator_1.CommandType.VSCODE,
                command: 'workbench.action.files.save',
            };
            const result = validator.validate(command);
            expect(result.valid).toBe(true);
        });
        it('应该拒绝缺少 type 的命令', () => {
            const command = {
                command: 'ls',
            };
            const result = validator.validate(command);
            expect(result.valid).toBe(false);
            expect(result.errors).toBeDefined();
            expect(result.errors?.some(e => e.includes('类型'))).toBe(true);
        });
        it('应该拒绝缺少 command 的命令', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
            };
            const result = validator.validate(command);
            expect(result.valid).toBe(false);
            expect(result.errors).toBeDefined();
            expect(result.errors?.some(e => e.includes('内容'))).toBe(true);
        });
        it('应该拒绝无效的命令类型', () => {
            const command = {
                type: 'invalid-type',
                command: 'ls',
            };
            const result = validator.validate(command);
            expect(result.valid).toBe(false);
            expect(result.errors).toBeDefined();
        });
        it('应该拒绝无效的参数类型', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'ls',
                args: 'invalid-args',
            };
            const result = validator.validate(command);
            expect(result.valid).toBe(false);
            expect(result.errors).toBeDefined();
        });
        it('应该拒绝无效的超时时间', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'ls',
                timeout: -1,
            };
            const result = validator.validate(command);
            expect(result.valid).toBe(false);
            expect(result.errors).toBeDefined();
        });
        it('应该警告危险命令', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'rm -rf /',
            };
            const result = validator.validate(command);
            expect(result.valid).toBe(true);
            expect(result.warnings).toBeDefined();
            expect(result.warnings?.some(w => w.includes('危险'))).toBe(true);
        });
        it('应该警告命令连接符', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'ls && rm file',
            };
            const result = validator.validate(command);
            expect(result.valid).toBe(true);
            expect(result.warnings).toBeDefined();
            expect(result.warnings?.some(w => w.includes('连接符'))).toBe(true);
        });
    });
    describe('isSafe', () => {
        it('应该认为安全的命令是安全的', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'ls',
            };
            expect(validator.isSafe(command)).toBe(true);
        });
        it('应该认为有错误的命令是不安全的', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                // 缺少 command
            };
            expect(validator.isSafe(command)).toBe(false);
        });
        it('应该认为有警告的命令是不安全的', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'rm file',
            };
            expect(validator.isSafe(command)).toBe(false);
        });
    });
    describe('requiresConfirmation', () => {
        it('应该在命令要求确认时返回 true', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'ls',
                requireConfirmation: true,
            };
            expect(validator.requiresConfirmation(command)).toBe(true);
        });
        it('应该在危险命令时返回 true', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'rm file',
            };
            expect(validator.requiresConfirmation(command)).toBe(true);
        });
        it('应该在安全命令时返回 false', () => {
            const command = {
                type: command_validator_1.CommandType.SHELL,
                command: 'ls',
            };
            expect(validator.requiresConfirmation(command)).toBe(false);
        });
    });
});
//# sourceMappingURL=command-validator.test.js.map