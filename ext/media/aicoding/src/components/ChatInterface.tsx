import React, { useState, useRef, useEffect } from 'react';
import ChatInput from './ChatInput';
import MessageList from './MessageList';
import { useSSE } from '../hooks/useSSE';
import { useAutoScroll } from '../hooks/useAutoScroll';
import { Message } from '../types';
import '../styles/ChatInterface.css';

const ChatInterface: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [userAtBottom, setUserAtBottom] = useState(true);

  // SSE Hook
  const { startStream, stopStream } = useSSE({
    onChunk: (content: string, isComplete: boolean) => {
      console.log('[ChatInterface] onChunk called with content length:', content.length, 'isComplete:', isComplete);
      
      // 处理空内容：如果是完成状态且内容为空，显示友好提示
      const displayContent = (isComplete && !content.trim()) 
        ? '抱歉，我无法找到相关信息。请确认文件路径是否正确，或文件是否已解析并上传到图数据库。'
        : content;
      
      setMessages(prev => {
        console.log('[ChatInterface] Current messages count:', prev.length);
        const lastMessage = prev[prev.length - 1];
        console.log('[ChatInterface] Last message:', lastMessage ? { role: lastMessage.role, complete: lastMessage.complete, contentLength: lastMessage.content.length } : 'none');
        
        // 如果最后一条消息是助手消息，无论是否完成都更新它（避免重复创建）
        if (lastMessage && lastMessage.role === 'assistant') {
          // 检查内容是否真的改变了，避免重复更新相同内容
          if (lastMessage.content === displayContent && lastMessage.complete === isComplete) {
            console.log('[ChatInterface] Content unchanged, skipping update');
            return prev;
          }
          // 更新最后一条助手消息
          console.log('[ChatInterface] Updating existing assistant message');
          return prev.map((msg, idx) => 
            idx === prev.length - 1 
              ? { ...msg, content: displayContent, complete: isComplete }
              : msg
          );
        } else {
          // 创建新的助手消息
          console.log('[ChatInterface] Creating new assistant message');
          const newMessage = {
            id: `msg-assistant-${Date.now()}`,
            role: 'assistant' as const,
            content: displayContent,
            complete: isComplete,
            timestamp: Date.now(),
          };
          console.log('[ChatInterface] New message created:', { id: newMessage.id, contentLength: newMessage.content.length, complete: newMessage.complete });
          const updatedMessages = [...prev, newMessage];
          console.log('[ChatInterface] Updated messages count:', updatedMessages.length);
          return updatedMessages;
        }
      });
    },
    onComplete: () => {
      setIsStreaming(false);
    },
    onError: (error: string) => {
      setIsStreaming(false);
      console.error('[ChatInterface] SSE error:', error);
      // 显示错误消息
      setMessages(prev => [...prev, {
        id: `msg-error-${Date.now()}`,
        role: 'assistant',
        content: `错误: ${error}`,
        complete: true,
        timestamp: Date.now(),
      }]);
    },
  });

  // 智能滚动
  useAutoScroll({
    messagesContainerRef,
    messagesEndRef,
    shouldScroll: userAtBottom,
    dependencies: [messages],
  });

  // 检测用户是否在底部
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container;
      const isAtBottom = scrollHeight - scrollTop - clientHeight < 50; // 50px 阈值
      setUserAtBottom(isAtBottom);
    };

    container.addEventListener('scroll', handleScroll);
    return () => container.removeEventListener('scroll', handleScroll);
  }, []);

  const handleSend = async (message: string) => {
    if (!message.trim() || isStreaming) return;

    // 添加用户消息
    const userMessage: Message = {
      id: `msg-user-${Date.now()}`,
      role: 'user',
      content: message,
      complete: true,
      timestamp: Date.now(),
    };
    console.log('[ChatInterface] Adding user message:', userMessage);
    setMessages(prev => {
      const newMessages = [...prev, userMessage];
      console.log('[ChatInterface] Messages after adding user:', newMessages.length);
      return newMessages;
    });
    setIsStreaming(true);
    setUserAtBottom(true);

    // 开始流式请求
    console.log('[ChatInterface] Starting stream for message:', message);
    await startStream(message);
  };

  const handleCancel = () => {
    stopStream();
    setIsStreaming(false);
  };

  return (
    <div className="chat-interface">
      <MessageList
        ref={messagesContainerRef}
        messages={messages}
        messagesEndRef={messagesEndRef}
      />
      <ChatInput
        onSend={handleSend}
        onCancel={handleCancel}
        disabled={isStreaming}
        isStreaming={isStreaming}
      />
    </div>
  );
};

export default ChatInterface;

