"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const react_1 = __importStar(require("react"));
const ChatInput_1 = __importDefault(require("./ChatInput"));
const MessageList_1 = __importDefault(require("./MessageList"));
const useSSE_1 = require("../hooks/useSSE");
const useAutoScroll_1 = require("../hooks/useAutoScroll");
require("../styles/ChatInterface.css");
const ChatInterface = () => {
    const [messages, setMessages] = (0, react_1.useState)([]);
    const [isStreaming, setIsStreaming] = (0, react_1.useState)(false);
    const messagesEndRef = (0, react_1.useRef)(null);
    const messagesContainerRef = (0, react_1.useRef)(null);
    const [userAtBottom, setUserAtBottom] = (0, react_1.useState)(true);
    // SSE Hook
    const { startStream, stopStream } = (0, useSSE_1.useSSE)({
        onChunk: (content, isComplete) => {
            setMessages(prev => {
                const lastMessage = prev[prev.length - 1];
                if (lastMessage && lastMessage.role === 'assistant' && !lastMessage.complete) {
                    // 增量更新最后一条助手消息
                    return prev.map((msg, idx) => idx === prev.length - 1
                        ? { ...msg, content: content, complete: isComplete }
                        : msg);
                }
                else {
                    // 创建新的助手消息
                    return [...prev, {
                            id: `msg-${Date.now()}`,
                            role: 'assistant',
                            content: content,
                            complete: isComplete,
                            timestamp: Date.now(),
                        }];
                }
            });
        },
        onComplete: () => {
            setIsStreaming(false);
        },
        onError: (error) => {
            setIsStreaming(false);
            console.error('[ChatInterface] SSE error:', error);
        },
    });
    // 智能滚动
    (0, useAutoScroll_1.useAutoScroll)({
        messagesContainerRef,
        messagesEndRef,
        shouldScroll: userAtBottom,
        dependencies: [messages],
    });
    // 检测用户是否在底部
    (0, react_1.useEffect)(() => {
        const container = messagesContainerRef.current;
        if (!container)
            return;
        const handleScroll = () => {
            const { scrollTop, scrollHeight, clientHeight } = container;
            const isAtBottom = scrollHeight - scrollTop - clientHeight < 50; // 50px 阈值
            setUserAtBottom(isAtBottom);
        };
        container.addEventListener('scroll', handleScroll);
        return () => container.removeEventListener('scroll', handleScroll);
    }, []);
    const handleSend = async (message) => {
        if (!message.trim() || isStreaming)
            return;
        // 添加用户消息
        const userMessage = {
            id: `msg-${Date.now()}`,
            role: 'user',
            content: message,
            complete: true,
            timestamp: Date.now(),
        };
        setMessages(prev => [...prev, userMessage]);
        setIsStreaming(true);
        setUserAtBottom(true);
        // 开始流式请求
        await startStream(message);
    };
    const handleCancel = () => {
        stopStream();
        setIsStreaming(false);
    };
    return (<div className="chat-interface">
      <MessageList_1.default ref={messagesContainerRef} messages={messages} messagesEndRef={messagesEndRef}/>
      <ChatInput_1.default onSend={handleSend} onCancel={handleCancel} disabled={isStreaming} isStreaming={isStreaming}/>
    </div>);
};
exports.default = ChatInterface;
//# sourceMappingURL=ChatInterface.js.map