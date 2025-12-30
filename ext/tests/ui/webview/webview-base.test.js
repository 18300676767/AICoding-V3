"use strict";
/**
 * Webview 基类单元测试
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
const webview_base_1 = require("../../../../src/ui/webview/webview-base");
const event_bus_1 = require("../../../../src/core/event-bus");
const dependency_injector_1 = require("../../../../src/core/dependency-injector");
const module_registry_1 = require("../../../../src/core/module-registry");
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
// Mock fs
jest.mock('fs', () => ({
    promises: {
        readFile: jest.fn(),
    },
}));
/**
 * 测试用的 WebviewBase 实现
 */
class TestWebviewBase extends webview_base_1.WebviewBase {
    constructor(context, extensionUri) {
        super(context, extensionUri);
    }
    setWebview(webview) {
        this.webview = webview;
    }
    getWebview() {
        return this.webview;
    }
    getWebviewContent() {
        return '<html><body>Test</body></html>';
    }
}
describe('WebviewBase', () => {
    let webviewBase;
    let mockContext;
    let mockExtensionUri;
    let mockWebview;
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
        mockExtensionUri = vscode.Uri.file('/test/extension');
        mockWebview = {
            postMessage: jest.fn(),
            asWebviewUri: jest.fn((uri) => uri),
            cspSource: 'test-csp-source',
        };
        webviewBase = new TestWebviewBase(mockContext, mockExtensionUri);
        webviewBase.setWebview(mockWebview);
    });
    describe('registerMessageHandler', () => {
        it('应该能够注册消息处理器', () => {
            const handler = jest.fn();
            webviewBase['registerMessageHandler']('test-message', handler);
            expect(webviewBase['messageHandlers'].has('test-message')).toBe(true);
        });
    });
    describe('handleMessage', () => {
        it('应该能够处理已注册的消息', async () => {
            const handler = jest.fn().mockResolvedValue(undefined);
            webviewBase['registerMessageHandler']('test-message', handler);
            const message = { type: 'test-message' };
            const result = await webviewBase['handleMessage'](message);
            expect(result).toBe(true);
            expect(handler).toHaveBeenCalledWith(message);
        });
        it('应该在消息未注册时返回 false', async () => {
            const message = { type: 'unknown-message' };
            const result = await webviewBase['handleMessage'](message);
            expect(result).toBe(false);
        });
        it('应该在处理器抛出错误时返回 false', async () => {
            const handler = jest.fn().mockRejectedValue(new Error('Handler error'));
            webviewBase['registerMessageHandler']('test-message', handler);
            const message = { type: 'test-message' };
            const result = await webviewBase['handleMessage'](message);
            expect(result).toBe(false);
        });
    });
    describe('postMessage', () => {
        it('应该能够发送消息到 Webview', () => {
            const message = { type: 'test-message', data: 'test' };
            webviewBase['postMessage'](message);
            expect(mockWebview.postMessage).toHaveBeenCalledWith(message);
        });
        it('应该在 Webview 不存在时不发送消息', () => {
            const webviewBaseWithoutWebview = new TestWebviewBase(mockContext, mockExtensionUri);
            const message = { type: 'test-message' };
            expect(() => {
                webviewBaseWithoutWebview['postMessage'](message);
            }).not.toThrow();
        });
    });
    describe('getResourceUri', () => {
        it('应该能够获取资源 URI', () => {
            const uri = webviewBase['getResourceUri']('media/test.css');
            expect(uri.fsPath).toContain('media/test.css');
        });
    });
    describe('getWebviewUri', () => {
        it('应该能够获取 Webview URI', () => {
            const uri = webviewBase['getWebviewUri']('media/test.css');
            expect(uri).toBeDefined();
        });
        it('应该在 Webview 不存在时返回资源 URI', () => {
            const webviewBaseWithoutWebview = new TestWebviewBase(mockContext, mockExtensionUri);
            const uri = webviewBaseWithoutWebview['getWebviewUri']('media/test.css');
            expect(uri).toBeDefined();
        });
    });
    describe('readFile', () => {
        it('应该能够读取文件', async () => {
            const mockContent = 'file content';
            fs.promises.readFile.mockResolvedValue(mockContent);
            const content = await webviewBase['readFile']('media/test.html');
            expect(content).toBe(mockContent);
            expect(fs.promises.readFile).toHaveBeenCalledWith(expect.stringContaining('media/test.html'), 'utf-8');
        });
    });
    describe('getHtmlTemplate', () => {
        it('应该能够获取 HTML 模板', async () => {
            const mockHtml = '<html>{{variable1}}{{variable2}}</html>';
            fs.promises.readFile.mockResolvedValue(mockHtml);
            const html = await webviewBase['getHtmlTemplate']('media/template.html', {
                variable1: 'value1',
                variable2: 'value2',
            });
            expect(html).toContain('value1');
            expect(html).toContain('value2');
            expect(html).not.toContain('{{variable1}}');
        });
        it('应该替换资源 URI', async () => {
            const mockHtml = '<link href="{{stylesUri}}"><script src="{{bundleUri}}"></script>';
            fs.promises.readFile.mockResolvedValue(mockHtml);
            const html = await webviewBase['getHtmlTemplate']('media/template.html');
            expect(html).not.toContain('{{stylesUri}}');
            expect(html).not.toContain('{{bundleUri}}');
        });
        it('应该替换 CSP nonce 和 source', async () => {
            const mockHtml = '<script nonce="{{nonce}}"></script><meta csp="{{cspSource}}">';
            fs.promises.readFile.mockResolvedValue(mockHtml);
            const html = await webviewBase['getHtmlTemplate']('media/template.html');
            expect(html).not.toContain('{{nonce}}');
            expect(html).not.toContain('{{cspSource}}');
        });
    });
    describe('getNonce', () => {
        it('应该生成随机 nonce', () => {
            const nonce1 = webviewBase['getNonce']();
            const nonce2 = webviewBase['getNonce']();
            expect(nonce1).toBeDefined();
            expect(nonce1.length).toBe(32);
            expect(nonce1).not.toBe(nonce2);
        });
    });
    describe('updateWebview', () => {
        it('应该能够更新 Webview 内容', () => {
            mockWebview.html = '';
            webviewBase['updateWebview']();
            expect(mockWebview.html).toBe('<html><body>Test</body></html>');
        });
        it('应该在 Webview 不存在时不更新', () => {
            const webviewBaseWithoutWebview = new TestWebviewBase(mockContext, mockExtensionUri);
            expect(() => {
                webviewBaseWithoutWebview['updateWebview']();
            }).not.toThrow();
        });
    });
    describe('dispose', () => {
        it('应该能够清理资源', () => {
            const mockDisposable = { dispose: jest.fn() };
            webviewBase['disposables'].push(mockDisposable);
            webviewBase.dispose();
            expect(mockDisposable.dispose).toHaveBeenCalled();
            expect(webviewBase['disposables']).toHaveLength(0);
            expect(webviewBase['messageHandlers'].size).toBe(0);
        });
    });
});
//# sourceMappingURL=webview-base.test.js.map