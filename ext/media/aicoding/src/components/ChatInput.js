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
Object.defineProperty(exports, "__esModule", { value: true });
const react_1 = __importStar(require("react"));
require("../styles/ChatInput.css");
const ChatInput = ({ onSend, onCancel, disabled = false, isStreaming = false, }) => {
    const [message, setMessage] = (0, react_1.useState)('');
    const textareaRef = (0, react_1.useRef)(null);
    // 自动调整高度
    (0, react_1.useEffect)(() => {
        const textarea = textareaRef.current;
        if (textarea) {
            textarea.style.height = 'auto';
            textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
        }
    }, [message]);
    const handleSend = () => {
        if (message.trim() && !disabled) {
            onSend(message.trim());
            setMessage('');
        }
    };
    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };
    const handleCancel = () => {
        onCancel();
    };
    return (<div className="chat-input-container">
      <div className="chat-input-wrapper">
        <textarea ref={textareaRef} className="chat-input" value={message} onChange={(e) => setMessage(e.target.value)} onKeyDown={handleKeyDown} placeholder={isStreaming ? "AI 正在回复..." : "输入消息... (Enter 发送, Shift+Enter 换行)"} disabled={disabled || isStreaming} rows={1}/>
        <div className="chat-input-actions">
          {isStreaming ? (<button className="chat-button chat-button-cancel" onClick={handleCancel}>
              取消
            </button>) : (<button className="chat-button chat-button-send" onClick={handleSend} disabled={!message.trim() || disabled}>
              发送
            </button>)}
        </div>
      </div>
    </div>);
};
exports.default = ChatInput;
//# sourceMappingURL=ChatInput.js.map