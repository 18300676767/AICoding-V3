import React, { useEffect, useRef } from 'react';
import '../styles/StreamingMessage.css';

interface StreamingMessageProps {
  content: string;
  complete: boolean;
}

const StreamingMessage: React.FC<StreamingMessageProps> = ({ content, complete }) => {
  const contentRef = useRef<HTMLDivElement>(null);

  // 增量更新内容
  useEffect(() => {
    if (contentRef.current) {
      // 使用 innerHTML 以支持基本的 Markdown 格式（如果需要）
      // 但为了安全，先使用 textContent，后续可以添加 Markdown 渲染库
      contentRef.current.textContent = content;
    }
  }, [content]);

  return (
    <div className="streaming-message">
      <div ref={contentRef} className="streaming-content">
        {content}
      </div>
      {!complete && <span className="streaming-cursor">▋</span>}
    </div>
  );
};

export default StreamingMessage;

