import React, { forwardRef } from 'react';
import MessageBubble from './MessageBubble';
import { Message } from '../types';
import '../styles/MessageList.css';

interface MessageListProps {
  messages: Message[];
  messagesEndRef: React.RefObject<HTMLDivElement>;
}

const MessageList = forwardRef<HTMLDivElement, MessageListProps>(
  ({ messages, messagesEndRef }, ref) => {
    return (
      <div ref={ref} className="message-list">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
        <div ref={messagesEndRef} />
      </div>
    );
  }
);

MessageList.displayName = 'MessageList';

export default MessageList;

