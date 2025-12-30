import { useEffect, RefObject } from 'react';

interface UseAutoScrollOptions {
  messagesContainerRef: RefObject<HTMLDivElement>;
  messagesEndRef: RefObject<HTMLDivElement>;
  shouldScroll: boolean;
  dependencies: any[];
}

export function useAutoScroll({
  messagesContainerRef,
  messagesEndRef,
  shouldScroll,
  dependencies,
}: UseAutoScrollOptions) {
  useEffect(() => {
    if (!shouldScroll) return;

    const container = messagesContainerRef.current;
    const endElement = messagesEndRef.current;
    if (!container || !endElement) return;

    // 使用 requestAnimationFrame 确保 DOM 更新后再滚动
    requestAnimationFrame(() => {
      endElement.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
  }, dependencies);
}

