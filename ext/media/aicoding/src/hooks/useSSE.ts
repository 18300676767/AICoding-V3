import { useRef, useCallback, useEffect } from 'react';

interface UseSSEOptions {
  onChunk: (content: string, isComplete: boolean) => void;
  onComplete: () => void;
  onError: (error: string) => void;
}

export function useSSE(options: UseSSEOptions) {
  const eventSourceRef = useRef<EventSource | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const accumulatedContentRef = useRef<string>('');
  const messageHandlerRef = useRef<((event: MessageEvent) => void) | null>(null);
  const isListeningRef = useRef<boolean>(false);
  const vscodeApiRef = useRef<any>(null); // 缓存 VS Code API 实例

  // 清理函数：移除消息监听器（但不清除 messageHandlerRef）
  const cleanup = useCallback(() => {
    // 先移除事件监听器，避免 abort 触发循环清理
    if (abortControllerRef.current) {
      const controller = abortControllerRef.current;
      abortControllerRef.current = null; // 先清空引用，避免循环
      try {
        controller.abort();
      } catch (error) {
        // 忽略 abort 错误
      }
    }
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    accumulatedContentRef.current = '';
  }, []);

  // 组件挂载时初始化 VS Code API 和添加全局消息监听器
  useEffect(() => {
    // 获取 VS Code API（只能获取一次）
    if (!vscodeApiRef.current) {
      vscodeApiRef.current = (window as any).acquireVsCodeApi?.();
      if (vscodeApiRef.current) {
        console.log('[useSSE] VS Code API acquired');
      } else {
        console.error('[useSSE] VS Code API not available');
      }
    }

    // 创建全局消息处理器
    const globalMessageHandler = (event: MessageEvent) => {
      const message = event.data;
      
      // 只处理我们关心的消息类型
      if (message.type === 'STREAM_CHAT_HISTORY' || 
          message.type === 'STREAM_CHAT_HISTORY_ENDED' || 
          message.type === 'chat:error') {
        console.log('[useSSE] Global handler received message:', message.type);
        
        // 如果有活动的消息处理器，调用它
        if (messageHandlerRef.current) {
          messageHandlerRef.current(event);
        } else {
          console.warn('[useSSE] No active message handler, message ignored:', message.type);
        }
      }
    };

    console.log('[useSSE] Adding global message listener on mount');
    window.addEventListener('message', globalMessageHandler);
    
    return () => {
      console.log('[useSSE] Removing global message listener on unmount');
      window.removeEventListener('message', globalMessageHandler);
      messageHandlerRef.current = null;
      cleanup();
    };
  }, [cleanup]);

  const startStream = useCallback(async (message: string) => {
    console.log('[useSSE] startStream called with message:', message);
    console.log('[useSSE] Current messageHandlerRef:', !!messageHandlerRef.current);
    
    // 清理之前的连接（但不清除 messageHandlerRef）
    cleanup();

    accumulatedContentRef.current = '';

    // 使用缓存的 VS Code API（不能重复调用 acquireVsCodeApi）
    const vscode = vscodeApiRef.current;
    if (!vscode) {
      console.error('[useSSE] VS Code API not available');
      options.onError('VS Code API not available');
      return;
    }

    // 先创建并添加消息监听器，确保在发送消息前就准备好接收
    const messageHandler = (event: MessageEvent) => {
      const message = event.data;
      console.log('[useSSE] Received message from extension:', message);
      
      if (message.type === 'STREAM_CHAT_HISTORY') {
        const history = message.history || [];
        console.log('[useSSE] STREAM_CHAT_HISTORY received, history length:', history.length, 'isComplete:', message.isComplete);
        
        // 查找助手消息（使用 entity === 'ASSISTANT' 和 markdownText）
        const assistantMessage = history.find((msg: any) => msg.entity === 'ASSISTANT');
        console.log('[useSSE] Assistant message found:', !!assistantMessage);
        
        if (assistantMessage) {
          const content = assistantMessage.markdownText || assistantMessage.content || '';
          console.log('[useSSE] Content to display:', content.substring(0, 100) + '...', 'isComplete:', message.isComplete);
          
          // 检查内容是否真的改变了，避免重复处理相同内容
          if (accumulatedContentRef.current === content && message.isComplete === false) {
            console.log('[useSSE] Content unchanged, skipping onChunk call');
            return;
          }
          
          accumulatedContentRef.current = content;
          console.log('[useSSE] Calling onChunk with content length:', content.length);
          options.onChunk(accumulatedContentRef.current, message.isComplete || false);
          console.log('[useSSE] onChunk called successfully');
        } else {
          console.warn('[useSSE] No assistant message found in history');
        }
      } else if (message.type === 'STREAM_CHAT_HISTORY_ENDED') {
        console.log('[useSSE] STREAM_CHAT_HISTORY_ENDED received');
        // 注意：STREAM_CHAT_HISTORY_ENDED 不调用 onChunk，只调用 onComplete
        // 避免重复处理 history 中的内容
        options.onComplete();
        // 延迟清除消息处理器，确保所有后续消息都能被处理
        // 注意：不清除 messageHandlerRef，因为可能还有延迟的消息到达
        // messageHandlerRef.current = null;
      } else if (message.type === 'chat:error') {
        console.error('[useSSE] chat:error received:', message.error);
        options.onError(message.error || 'Unknown error');
        // 错误后清除消息处理器引用（但不清理其他资源）
        messageHandlerRef.current = null;
      } else {
        console.log('[useSSE] Unknown message type:', message.type);
      }
    };

    // 保存处理器引用，以便后续清理
    messageHandlerRef.current = messageHandler;
    console.log('[useSSE] Message handler saved, ready to receive messages');

    // 通过 VS Code API 发送消息到扩展
    console.log('[useSSE] Sending message to extension:', { type: 'chat:send', message });
    vscode.postMessage({
      type: 'chat:send',
      message: message,
    });
    console.log('[useSSE] Message sent successfully');

    // 创建新的 AbortController（不添加 abort 事件监听器，避免循环清理）
    abortControllerRef.current = new AbortController();
  }, [options, cleanup]);

  const stopStream = useCallback(() => {
    cleanup();
  }, [cleanup]);

  return {
    startStream,
    stopStream,
  };
}

