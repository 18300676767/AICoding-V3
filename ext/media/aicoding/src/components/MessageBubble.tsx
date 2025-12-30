import React from 'react';
import StreamingMessage from './StreamingMessage';
import { Message } from '../types';
import '../styles/MessageBubble.css';

interface MessageBubbleProps {
  message: Message;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message }) => {
  const isUser = message.role === 'user';

  return (
    <div className={`message-bubble ${isUser ? 'message-bubble-user' : 'message-bubble-assistant'}`}>
      <div className="message-content">
        {isUser ? (
          <div className="message-text">{message.content}</div>
        ) : (
          <StreamingMessage content={message.content} complete={message.complete} />
        )}
      </div>
    </div>
  );
};

export default MessageBubble;

