"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.useSSE = useSSE;
const react_1 = require("react");
function useSSE(options) {
    const eventSourceRef = (0, react_1.useRef)(null);
    const abortControllerRef = (0, react_1.useRef)(null);
    const accumulatedContentRef = (0, react_1.useRef)('');
    const startStream = (0, react_1.useCallback)(async (message) => {
        // 清理之前的连接
        if (eventSourceRef.current) {
            eventSourceRef.current.close();
        }
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
        accumulatedContentRef.current = '';
        // 获取 VS Code API
        const vscode = window.acquireVsCodeApi?.();
        if (!vscode) {
            options.onError('VS Code API not available');
            return;
        }
        // 通过 VS Code API 发送消息到扩展
        vscode.postMessage({
            type: 'chat:send',
            message: message,
        });
        // 监听来自扩展的消息
        const messageHandler = (event) => {
            const message = event.data;
            if (message.type === 'STREAM_CHAT_HISTORY') {
                const history = message.history || [];
                const assistantMessage = history.find((msg) => msg.role === 'assistant');
                if (assistantMessage) {
                    accumulatedContentRef.current = assistantMessage.content || '';
                    options.onChunk(accumulatedContentRef.current, message.isComplete || false);
                }
            }
            else if (message.type === 'STREAM_CHAT_HISTORY_ENDED') {
                options.onComplete();
            }
            else if (message.type === 'chat:error') {
                options.onError(message.error || 'Unknown error');
            }
        };
        window.addEventListener('message', messageHandler);
        // 保存清理函数
        abortControllerRef.current = new AbortController();
        abortControllerRef.current.signal.addEventListener('abort', () => {
            window.removeEventListener('message', messageHandler);
        });
    }, [options]);
    const stopStream = (0, react_1.useCallback)(() => {
        if (eventSourceRef.current) {
            eventSourceRef.current.close();
            eventSourceRef.current = null;
        }
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
            abortControllerRef.current = null;
        }
        accumulatedContentRef.current = '';
    }, []);
    return {
        startStream,
        stopStream,
    };
}
//# sourceMappingURL=useSSE.js.map