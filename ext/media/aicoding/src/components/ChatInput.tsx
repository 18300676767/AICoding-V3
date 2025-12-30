import React, { useState, KeyboardEvent, useRef, useEffect } from 'react';
import '../styles/ChatInput.css';

interface ChatInputProps {
  onSend: (message: string) => void;
  onCancel: () => void;
  disabled?: boolean;
  isStreaming?: boolean;
}

const ChatInput: React.FC<ChatInputProps> = ({
  onSend,
  onCancel,
  disabled = false,
  isStreaming = false,
}) => {
  const [message, setMessage] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 自动调整高度
  useEffect(() => {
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

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleCancel = () => {
    onCancel();
  };

  return (
    <div className="chat-input-container">
      <div className="chat-input-wrapper">
        <textarea
          ref={textareaRef}
          className="chat-input"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isStreaming ? "AI 正在回复..." : "输入消息... (Enter 发送, Shift+Enter 换行)"}
          disabled={disabled || isStreaming}
          rows={1}
        />
        <div className="chat-input-actions">
          {isStreaming ? (
            <button
              className="chat-button chat-button-cancel"
              onClick={handleCancel}
            >
              取消
            </button>
          ) : (
            <button
              className="chat-button chat-button-send"
              onClick={handleSend}
              disabled={!message.trim() || disabled}
            >
              发送
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatInput;

