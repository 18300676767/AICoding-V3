// 历史记录服务
import { getHistoryHash, getMarkdownHash } from '../utils/formatUtils.js';
import { createBubble, updateBubbleContent } from '../view/bubbleView.js';

/**
 * 渲染历史记录（带防抖）
 */
export function createHistoryRenderer(historyEl) {
  let renderHistoryTimeout = null;
  let lastHistoryHash = '';

  function renderHistory(history = []) {
    const historyHash = getHistoryHash(history);
    if (historyHash === lastHistoryHash) {
      historyEl.scrollTop = historyEl.scrollHeight;
      return;
    }
    lastHistoryHash = historyHash;
    
    if (renderHistoryTimeout) {
      clearTimeout(renderHistoryTimeout);
      renderHistoryTimeout = null;
    }
    
    renderHistoryTimeout = setTimeout(() => {
      renderHistoryInternal(history);
      renderHistoryTimeout = null;
    }, 50);
  }

  function renderHistoryInternal(history = []) {
    // 调试日志：检查接收到的历史记录
    console.log('[HistoryService] renderHistoryInternal 被调用，历史记录数量:', history.length);
    
    // 检查历史记录数据的完整性
    if (!Array.isArray(history)) {
      console.error('[HistoryService] 历史记录不是数组:', typeof history, history);
      return;
    }
    
    const systemItems = history.filter(item => item.entity === 'SYSTEM' || item.entity === 'ASSISTANT');
    systemItems.forEach((item, index) => {
      // 检查 markdownText 的类型
      const markdownTextType = typeof item.markdownText;
      const markdownTextIsString = markdownTextType === 'string';
      const markdownTextIsObject = markdownTextType === 'object' && item.markdownText !== null;
      
      console.log(`[HistoryService] SYSTEM/ASSISTANT 消息 ${index}:`, {
        id: item.id,
        entity: item.entity,
        markdownTextType: markdownTextType,
        markdownTextIsString: markdownTextIsString,
        markdownTextIsObject: markdownTextIsObject,
        markdownTextValue: markdownTextIsObject ? '[OBJECT]' : (item.markdownText?.substring(0, 100) || '空'),
        markdownTextLength: markdownTextIsString ? item.markdownText.length : 0,
        hasWorkspaceChange: !!(item.workspaceChange && Array.isArray(item.workspaceChange.files) && item.workspaceChange.files.length > 0)
      });
      
      // 如果 markdownText 是对象，记录详细信息
      if (markdownTextIsObject) {
        console.error(`[HistoryService] 发现对象类型的 markdownText!`, {
          itemId: item.id,
          entity: item.entity,
          markdownText: item.markdownText,
          markdownTextKeys: Object.keys(item.markdownText || {}),
          fullItem: item
        });
      }
    });

    // 增量更新：只更新变化的部分，避免清空所有内容导致卡片闪烁
    const existingBubbles = new Map();
    const currentBubbles = Array.from(historyEl.children);
    
    // 建立现有气泡的映射（使用 item.id 作为唯一键）
    currentBubbles.forEach(bubble => {
      const bubbleId = bubble.getAttribute('data-item-id');
      const chatSectionId = bubble.getAttribute('data-chat-section-id');
      const entity = bubble.classList.contains('user') ? 'USER' : 'ASSISTANT';
      
      const uniqueKey = bubbleId || (chatSectionId ? `${chatSectionId}-${entity}` : null);
      if (uniqueKey) {
        existingBubbles.set(uniqueKey, bubble);
      }
    });
    
    // 创建新的气泡列表（按顺序）
    const newBubbles = [];
    
    // 按顺序处理历史记录
    history.forEach((item) => {
      const isUserMessage = item?.entity === 'USER';
      // 修复：检查 markdownText 是否为非空字符串（trim 后）
      // 确保 markdownText 是字符串
      let markdownTextValue = item?.markdownText;
      if (markdownTextValue && typeof markdownTextValue !== 'string') {
        console.warn('[HistoryService] 【业务修复】markdownText 不是字符串，类型:', typeof markdownTextValue, markdownTextValue);
        
        // 如果是对象，尝试提取内容或转换为 JSON
        if (typeof markdownTextValue === 'object' && markdownTextValue !== null) {
          const obj = markdownTextValue;
          if ('content' in obj && typeof obj.content === 'string') {
            markdownTextValue = obj.content;
          } else if ('text' in obj && typeof obj.text === 'string') {
            markdownTextValue = obj.text;
          } else if ('message' in obj && typeof obj.message === 'string') {
            markdownTextValue = obj.message;
          } else {
            markdownTextValue = JSON.stringify(markdownTextValue, null, 2);
          }
        } else {
          markdownTextValue = String(markdownTextValue || '');
        }
        
        // 最终确保是字符串
        if (typeof markdownTextValue !== 'string') {
          markdownTextValue = String(markdownTextValue || '');
        }
      } else if (!markdownTextValue) {
        markdownTextValue = '';
      }
      const markdownText = markdownTextValue || '';
      const hasMarkdownContent = markdownText.trim().length > 0;
      const hasWorkspaceChange = !!(item?.workspaceChange && Array.isArray(item.workspaceChange.files) && item.workspaceChange.files.length > 0);
      const hasContent = hasMarkdownContent || hasWorkspaceChange;
      
      // 调试日志：检查每个消息项
      if (!isUserMessage) {
        console.log(`[HistoryService] 处理非用户消息:`, {
          entity: item.entity,
          markdownTextLength: markdownText.length,
          markdownTextTrimmedLength: markdownText.trim().length,
          markdownTextPreview: markdownText.substring(0, 100) || '空',
          hasWorkspaceChange,
          hasContent,
          willRender: hasContent
        });
      }
      
      if (!isUserMessage && !hasContent) {
        console.log(`[HistoryService] 跳过渲染：非用户消息且无内容`, {
          entity: item.entity,
          markdownText: markdownText.substring(0, 50),
          hasWorkspaceChange
        });
        return;
      }
      
      const itemId = item.id || '';
      const chatSectionId = item.chatSectionId || '';
      const uniqueKey = itemId || (chatSectionId ? `${chatSectionId}-${item.entity}` : '');
      const existingBubble = uniqueKey ? existingBubbles.get(uniqueKey) : null;
      
      // markdownText 已在上面声明（第 68 行），这里直接使用
      const currentHash = isUserMessage && !markdownText ? 'user-empty' : getMarkdownHash(markdownText);
      const existingHash = existingBubble ? existingBubble.getAttribute('data-markdown-hash') : null;
      
      let bubble;
      
      // 如果气泡已存在且内容没有变化，直接复用
      if (existingBubble && existingHash === currentHash) {
        bubble = existingBubble;
      } 
      // 如果气泡已存在但内容变化，更新内容
      else if (existingBubble) {
        updateBubbleContent(existingBubble, item);
        existingBubble.setAttribute('data-markdown-hash', currentHash);
        bubble = existingBubble;
      } 
      // 否则创建新气泡
      else {
        bubble = createBubble(item);
        if (bubble) {
          if (itemId) {
            bubble.setAttribute('data-item-id', itemId);
          }
          if (chatSectionId) {
            bubble.setAttribute('data-chat-section-id', chatSectionId);
          }
          bubble.setAttribute('data-markdown-hash', currentHash);
        }
      }
      
      if (bubble) {
        newBubbles.push(bubble);
      }
    });
    
    // 如果顺序和内容都没有变化，不需要重新渲染
    if (newBubbles.length === currentBubbles.length && 
        newBubbles.every((bubble, index) => bubble === currentBubbles[index])) {
      historyEl.scrollTop = historyEl.scrollHeight;
      return;
    }
    
    // 清空容器并添加新气泡（保持顺序）
    historyEl.replaceChildren(...newBubbles);
    
    historyEl.scrollTop = historyEl.scrollHeight;
  }

  return {
    renderHistory,
    renderHistoryInternal,
    clearCache: () => {
      lastHistoryHash = '';
    }
  };
}

