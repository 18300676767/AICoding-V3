// 气泡视图
import { formatTime } from '../utils/formatUtils.js';
import { renderMarkdown } from '../services/markdownRenderer.js';
import { extractFilePathFromDiff } from '../utils/diffUtils.js';
import { createWorkspaceChangeFile } from './diffCardView.js';

/**
 * 检查文本容器是否有实际内容
 */
function hasRealContent(container) {
  return Array.from(container.childNodes).some(node => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent.trim().length > 0;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      return node.textContent.trim().length > 0;
    }
    return false;
  });
}

/**
 * 创建气泡元素
 */
export function createBubble(item) {
  const bubble = document.createElement('div');
  bubble.className = `chat-bubble ${item.entity === 'USER' ? 'user' : 'assistant'}`;
  
  // 设置唯一标识符，优先使用 item.id
  const itemId = item.id || '';
  const chatSectionId = item.chatSectionId || '';
  
  if (itemId) {
    bubble.setAttribute('data-item-id', itemId);
  }
  if (chatSectionId) {
    bubble.setAttribute('data-chat-section-id', chatSectionId);
  }

  const meta = document.createElement('div');
  meta.className = 'bubble-meta';
  const metaName = document.createElement('span');
  metaName.textContent = item.entity === 'USER' ? '你' : 'AI';
  const metaTime = document.createElement('time');
  metaTime.textContent = formatTime(item.timestamp);
  meta.append(metaName, metaTime);

  const hasWorkspaceChange = !!(item.workspaceChange && Array.isArray(item.workspaceChange.files) && item.workspaceChange.files.length > 0);
  
  // 添加 meta
  bubble.append(meta);
  
  // 对于用户消息，直接显示原始文本
  if (item.entity === 'USER') {
    // 确保 markdownText 是字符串
    let userTextValue = item.markdownText;
    if (userTextValue && typeof userTextValue !== 'string') {
      console.warn('[BubbleView] 用户消息 markdownText 不是字符串，类型:', typeof userTextValue);
      if (typeof userTextValue === 'object') {
        userTextValue = JSON.stringify(userTextValue, null, 2);
      } else {
        userTextValue = String(userTextValue);
      }
    }
    const userText = (userTextValue || '').trim();
    if (userText) {
      const textContainer = document.createElement('div');
      textContainer.className = 'bubble-text';
      const markdownFragment = renderMarkdown(userText, false);
      textContainer.append(markdownFragment);
      bubble.append(textContainer);
    }
    return bubble;
  }
  
  // 对于系统消息（AI 回复）
  // 【根因定位】确保 markdownText 是字符串，如果是对象则转换为 JSON 字符串或空字符串
  let markdownTextValue = item?.markdownText;
  const originalMarkdownTextType = typeof markdownTextValue;
  
  // 【根因定位】记录原始类型
  if (originalMarkdownTextType !== 'string') {
    console.error('[BubbleView] ⚠️【根因定位】createBubble: markdownText 不是字符串！', {
      itemId: item?.id,
      entity: item?.entity,
      markdownTextType: originalMarkdownTextType,
      markdownTextValue: markdownTextValue,
      markdownTextKeys: originalMarkdownTextType === 'object' && markdownTextValue !== null
        ? Object.keys(markdownTextValue)
        : null,
      markdownTextStringified: originalMarkdownTextType === 'object' && markdownTextValue !== null
        ? JSON.stringify(markdownTextValue).substring(0, 300)
        : String(markdownTextValue).substring(0, 300),
      fullItem: item
    });
  }
  
  if (markdownTextValue && typeof markdownTextValue !== 'string') {
    console.warn('[BubbleView] 【业务修复】markdownText 不是字符串，开始转换，类型:', typeof markdownTextValue);
    
    // 如果是对象，尝试提取内容或转换为 JSON
    if (typeof markdownTextValue === 'object' && markdownTextValue !== null) {
      const obj = markdownTextValue;
      if ('content' in obj && typeof obj.content === 'string') {
        markdownTextValue = obj.content;
        console.log('[BubbleView] 【业务修复】从对象中提取 content 字段', {
          extractedLength: markdownTextValue.length,
          extractedPreview: markdownTextValue.substring(0, 100)
        });
      } else if ('text' in obj && typeof obj.text === 'string') {
        markdownTextValue = obj.text;
        console.log('[BubbleView] 【业务修复】从对象中提取 text 字段', {
          extractedLength: markdownTextValue.length,
          extractedPreview: markdownTextValue.substring(0, 100)
        });
      } else if ('message' in obj && typeof obj.message === 'string') {
        markdownTextValue = obj.message;
        console.log('[BubbleView] 【业务修复】从对象中提取 message 字段', {
          extractedLength: markdownTextValue.length,
          extractedPreview: markdownTextValue.substring(0, 100)
        });
      } else {
        markdownTextValue = JSON.stringify(markdownTextValue, null, 2);
        console.log('[BubbleView] 【业务修复】对象已转换为 JSON 字符串', {
          convertedLength: markdownTextValue.length,
          convertedPreview: markdownTextValue.substring(0, 100)
        });
      }
    } else {
      markdownTextValue = String(markdownTextValue || '');
      console.log('[BubbleView] 【业务修复】非字符串已转换为字符串', {
        convertedLength: markdownTextValue.length,
        convertedPreview: markdownTextValue.substring(0, 100)
      });
    }
  } else if (!markdownTextValue) {
    markdownTextValue = '';
  }
  
  // 【根因定位】最终检查
  if (typeof markdownTextValue !== 'string') {
    console.error('[BubbleView] ⚠️【业务修复】转换后 markdownText 仍然不是字符串！', {
      itemId: item?.id,
      markdownTextType: typeof markdownTextValue,
      markdownTextValue: markdownTextValue
    });
    markdownTextValue = String(markdownTextValue || '');
  }
  
  const originalMarkdown = (markdownTextValue || '').trim();
  
  // 【根因定位】记录最终值（仅对 SYSTEM 消息记录）
  if (item?.entity === 'SYSTEM' && originalMarkdown.length > 0) {
    console.log('[BubbleView] 【根因定位】createBubble: 最终 markdownText', {
      itemId: item?.id,
      originalType: originalMarkdownTextType,
      finalType: typeof originalMarkdown,
      finalLength: originalMarkdown.length,
      finalPreview: originalMarkdown.substring(0, 200),
      wasConverted: originalMarkdownTextType !== 'string'
    });
  }
  
  if (!originalMarkdown && !hasWorkspaceChange) {
    return null;
  }
  
  // 检查 markdown 中是否还有不完整的 diff 代码块（流式输出中）
  let hasIncompleteDiff = false;
  const diffStartMatches = [];
  let diffStartMatch;
  const diffStartRegex = /```diff\s*\n/g;
  while ((diffStartMatch = diffStartRegex.exec(originalMarkdown)) !== null) {
    diffStartMatches.push(diffStartMatch.index);
  }
  
  if (diffStartMatches.length > 0) {
    const lastDiffStart = diffStartMatches[diffStartMatches.length - 1];
    const afterLastDiffStart = originalMarkdown.slice(lastDiffStart + 7);
    const hasEndMarker = afterLastDiffStart.includes('```');
    hasIncompleteDiff = !hasEndMarker;
  }
  
  const markdownFragment = renderMarkdown(originalMarkdown, false);
  
  // 如果所有 diff 代码块都完整了，用 workspaceChange.files 的卡片替换 renderMarkdown 创建的卡片
  if (!hasIncompleteDiff && hasWorkspaceChange) {
    // 从原始 markdown 中提取所有 diff 代码块的文件路径（按顺序，去重）
    const diffFilePaths = [];
    const seenFilePaths = new Set(); // 用于去重
    const codeBlockRegex = /```diff\s*\n([\s\S]*?)```/g;
    let diffMatch;
    while ((diffMatch = codeBlockRegex.exec(originalMarkdown)) !== null) {
      const filePath = extractFilePathFromDiff(diffMatch[1]);
      if (filePath && filePath !== 'unknown') {
        const normalizedPath = filePath.replace(/^[\/\\]+/, '');
        // 避免重复添加相同的文件路径
        if (!seenFilePaths.has(filePath) && !seenFilePaths.has(normalizedPath)) {
          diffFilePaths.push(filePath);
          seenFilePaths.add(filePath);
          seenFilePaths.add(normalizedPath);
        }
      }
    }
    
    // 创建文件路径到文件的映射（使用第一个匹配的文件，避免重复）
    const fileMap = new Map();
    const usedFiles = new Set(); // 跟踪已使用的文件
    item.workspaceChange.files.forEach(file => {
      const normalizedPath = file.filePath.replace(/^[\/\\]+/, '');
      // 只有当文件还没有被使用时才添加到 Map
      if (!usedFiles.has(file.filePath) && !usedFiles.has(normalizedPath)) {
        fileMap.set(file.filePath, file);
        fileMap.set(normalizedPath, file);
        usedFiles.add(file.filePath);
        usedFiles.add(normalizedPath);
      }
    });
    
    // 从 markdownFragment 中按顺序提取元素，用 workspaceChange 的卡片替换卡片占位符
    // 使用文件路径匹配，而不是索引匹配，避免顺序不一致的问题
    const orderedElements = [];
    
    if (markdownFragment.hasChildNodes()) {
      const children = Array.from(markdownFragment.childNodes);
      children.forEach(child => {
        // 只检查直接子元素是否为 workspace-change-card，不使用 querySelector 避免匹配嵌套元素
        if (child.nodeType === Node.ELEMENT_NODE && 
            child.classList.contains('workspace-change-card')) {
          // 从占位卡片中提取文件路径（renderMarkdown 创建的卡片应该包含正确的文件路径）
          const placeholderPathEl = child.querySelector('.workspace-change-file__path');
          const placeholderFilePath = placeholderPathEl ? placeholderPathEl.textContent.trim() : null;
          
          // 尝试从占位卡片中提取文件路径，如果失败则使用 diffFilePaths 的顺序匹配
          let file = null;
          if (placeholderFilePath) {
            // 优先使用占位卡片中的文件路径进行匹配
            file = fileMap.get(placeholderFilePath) || fileMap.get(placeholderFilePath.replace(/^[\/\\]+/, ''));
          }
          
          // 如果占位卡片中没有文件路径，或者匹配失败，尝试使用 diffFilePaths 的顺序匹配（向后兼容）
          if (!file && diffFilePaths.length > 0) {
            // 找到当前卡片在 markdownFragment 中的索引
            const cardIndex = Array.from(markdownFragment.querySelectorAll('.workspace-change-card')).indexOf(child);
            if (cardIndex >= 0 && cardIndex < diffFilePaths.length) {
              const filePath = diffFilePaths[cardIndex];
              file = fileMap.get(filePath) || fileMap.get(filePath.replace(/^[\/\\]+/, ''));
            }
          }
          
          if (file) {
            // 找到匹配的文件，用完整卡片替换占位卡片
            const cardContainer = document.createElement('div');
            cardContainer.className = 'workspace-change-card';
            cardContainer.append(createWorkspaceChangeFile(item, file));
            orderedElements.push(cardContainer);
          } else {
            // 如果找不到对应的文件，保留原始卡片（占位卡片）
            orderedElements.push(child);
          }
        } else {
          orderedElements.push(child);
        }
      });
    }
    
    // 按顺序添加到气泡：文本和卡片混合，保持原始顺序
    let currentTextContainer = null;
    
    orderedElements.forEach(element => {
      // 只检查直接元素是否为 workspace-change-card，不使用 querySelector 避免匹配嵌套元素
      const isCard = element.nodeType === Node.ELEMENT_NODE && 
                     element.classList && 
                     element.classList.contains('workspace-change-card');
      
      if (isCard) {
        if (currentTextContainer) {
          if (hasRealContent(currentTextContainer)) {
            bubble.append(currentTextContainer);
          }
          currentTextContainer = null;
        }
        bubble.append(element);
      } else {
        if (!currentTextContainer) {
          currentTextContainer = document.createElement('div');
          currentTextContainer.className = 'bubble-text';
        }
        currentTextContainer.append(element);
      }
    });
    
    if (currentTextContainer) {
      if (hasRealContent(currentTextContainer)) {
        bubble.append(currentTextContainer);
      }
    }
    
    // 如果有多个文件，在右下角添加全局的 keepAll/UndoAll 按钮
    const allCards = bubble.querySelectorAll('.workspace-change-card');
    if (allCards.length > 1 && item.workspaceChange?.files && item.workspaceChange.files.length > 1) {
      const globalActionsContainer = document.createElement('div');
      globalActionsContainer.className = 'workspace-change-global-actions';
      globalActionsContainer.style.cssText = 'display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.08);';
      
      const keepAllBtn = document.createElement('button');
      keepAllBtn.className = 'workspace-change-file__action';
      keepAllBtn.textContent = '保留所有变更';
      keepAllBtn.title = '保留所有文件的变更';
      keepAllBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        // 对所有文件卡片执行 keepAll
        allCards.forEach(card => {
          const fileCard = card.querySelector('.workspace-change-file');
          if (fileCard && !fileCard.classList.contains('workspace-change-file--accepted') && !fileCard.classList.contains('workspace-change-file--rejected')) {
            const codeBlock = fileCard.querySelector('.code-block');
            if (codeBlock) {
              const allAddedLines = codeBlock.querySelectorAll('.code-line.added');
              const allRemovedLines = codeBlock.querySelectorAll('.code-line.removed');
              allAddedLines.forEach(lineEl => {
                lineEl.classList.add('line-kept');
                lineEl.classList.remove('line-undoed');
                const keepBtn = lineEl.querySelector('.code-line__action--keep');
                const undoBtn = lineEl.querySelector('.code-line__action--undo');
                if (keepBtn) keepBtn.disabled = true;
                if (undoBtn) undoBtn.disabled = false;
              });
              allRemovedLines.forEach(lineEl => {
                lineEl.classList.add('line-undoed');
                lineEl.classList.remove('line-kept');
                const keepBtn = lineEl.querySelector('.code-line__action--keep');
                const undoBtn = lineEl.querySelector('.code-line__action--undo');
                if (keepBtn) keepBtn.disabled = false;
                if (undoBtn) undoBtn.disabled = true;
              });
            }
          }
        });
      });
      
      const undoAllBtn = document.createElement('button');
      undoAllBtn.className = 'workspace-change-file__action';
      undoAllBtn.textContent = '撤销所有变更';
      undoAllBtn.title = '撤销所有文件的变更';
      undoAllBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        // 对所有文件卡片执行 undoAll
        allCards.forEach(card => {
          const fileCard = card.querySelector('.workspace-change-file');
          if (fileCard && !fileCard.classList.contains('workspace-change-file--accepted') && !fileCard.classList.contains('workspace-change-file--rejected')) {
            const codeBlock = fileCard.querySelector('.code-block');
            if (codeBlock) {
              const allAddedLines = codeBlock.querySelectorAll('.code-line.added');
              const allRemovedLines = codeBlock.querySelectorAll('.code-line.removed');
              allAddedLines.forEach(lineEl => {
                lineEl.classList.add('line-undoed');
                lineEl.classList.remove('line-kept');
                const keepBtn = lineEl.querySelector('.code-line__action--keep');
                const undoBtn = lineEl.querySelector('.code-line__action--undo');
                if (keepBtn) keepBtn.disabled = false;
                if (undoBtn) undoBtn.disabled = true;
              });
              allRemovedLines.forEach(lineEl => {
                lineEl.classList.add('line-kept');
                lineEl.classList.remove('line-undoed');
                const keepBtn = lineEl.querySelector('.code-line__action--keep');
                const undoBtn = lineEl.querySelector('.code-line__action--undo');
                if (keepBtn) keepBtn.disabled = true;
                if (undoBtn) undoBtn.disabled = false;
              });
            }
          }
        });
      });
      
      globalActionsContainer.append(keepAllBtn, undoAllBtn);
      bubble.append(globalActionsContainer);
    }
  } else {
    // 流式输出中，直接使用 renderMarkdown 的结果
    if (markdownFragment.hasChildNodes() || originalMarkdown.trim()) {
      const textContainer = document.createElement('div');
      textContainer.className = 'bubble-text';
      textContainer.append(markdownFragment);
      bubble.append(textContainer);
    }
  }
  
  if (item.entity === 'USER') {
    return bubble;
  }

  // 对于系统消息，如果既没有文本也没有卡片，不显示这个气泡
  if (!bubble.querySelector('.bubble-text') && !bubble.querySelector('.workspace-change-card')) {
    return null;
  }

  return bubble;
}

/**
 * 更新现有气泡的内容
 */
export function updateBubbleContent(bubble, item) {
  // 移除旧的内容（保留 meta）
  const meta = bubble.querySelector('.bubble-meta');
  const oldTextContainers = bubble.querySelectorAll('.bubble-text');
  const oldDiffBlocks = bubble.querySelectorAll('.workspace-change-card');
  
  // 清空气泡内容（除了 meta）
  oldTextContainers.forEach(container => container.remove());
  oldDiffBlocks.forEach(block => block.remove());
  
  // 对于用户消息，直接更新文本
  if (item.entity === 'USER') {
    // 确保 markdownText 是字符串
    let userTextValue = item.markdownText;
    if (userTextValue && typeof userTextValue !== 'string') {
      console.warn('[BubbleView] updateBubbleContent: 用户消息 markdownText 不是字符串，类型:', typeof userTextValue, userTextValue);
      if (typeof userTextValue === 'object') {
        userTextValue = JSON.stringify(userTextValue, null, 2);
      } else {
        userTextValue = String(userTextValue);
      }
    }
    const userText = (userTextValue || '').trim();
    if (userText) {
      const textContainer = document.createElement('div');
      textContainer.className = 'bubble-text';
      const markdownFragment = renderMarkdown(userText, false);
      textContainer.append(markdownFragment);
      bubble.append(textContainer);
    }
    return;
  }

  // 对于系统消息，按照原始 markdown 顺序渲染
  const hasWorkspaceChange = !!(item.workspaceChange && Array.isArray(item.workspaceChange.files) && item.workspaceChange.files.length > 0);
  
  // 【根因定位】确保 markdownText 是字符串
  let markdownTextValue = item?.markdownText;
  const originalMarkdownTextType = typeof markdownTextValue;
  
  // 【根因定位】记录原始类型
  if (originalMarkdownTextType !== 'string') {
    console.error('[BubbleView] ⚠️【根因定位】updateBubbleContent: markdownText 不是字符串！', {
      itemId: item?.id,
      entity: item?.entity,
      markdownTextType: originalMarkdownTextType,
      markdownTextValue: markdownTextValue,
      markdownTextKeys: originalMarkdownTextType === 'object' && markdownTextValue !== null
        ? Object.keys(markdownTextValue)
        : null,
      markdownTextStringified: originalMarkdownTextType === 'object' && markdownTextValue !== null
        ? JSON.stringify(markdownTextValue).substring(0, 300)
        : String(markdownTextValue).substring(0, 300),
      fullItem: item
    });
  }
  
  if (markdownTextValue && typeof markdownTextValue !== 'string') {
    console.warn('[BubbleView] 【根因定位】updateBubbleContent: markdownText 不是字符串，开始转换，类型:', typeof markdownTextValue);
    if (typeof markdownTextValue === 'object') {
      markdownTextValue = JSON.stringify(markdownTextValue, null, 2);
      console.log('[BubbleView] 【根因定位】updateBubbleContent: 对象已转换为 JSON 字符串', {
        convertedLength: markdownTextValue.length,
        convertedPreview: markdownTextValue.substring(0, 100)
      });
    } else {
      markdownTextValue = String(markdownTextValue);
      console.log('[BubbleView] 【根因定位】updateBubbleContent: 非字符串已转换为字符串', {
        convertedLength: markdownTextValue.length,
        convertedPreview: markdownTextValue.substring(0, 100)
      });
    }
  }
  
  // 【根因定位】最终检查
  if (typeof markdownTextValue !== 'string') {
    console.error('[BubbleView] ⚠️【根因定位】updateBubbleContent: 转换后 markdownText 仍然不是字符串！', {
      itemId: item?.id,
      markdownTextType: typeof markdownTextValue,
      markdownTextValue: markdownTextValue
    });
    markdownTextValue = String(markdownTextValue || '');
  }
  
  const originalMarkdown = (markdownTextValue || '').trim();
  
  // 【根因定位】记录最终值（仅对 SYSTEM 消息记录）
  if (item?.entity === 'SYSTEM' && originalMarkdown.length > 0) {
    console.log('[BubbleView] 【根因定位】updateBubbleContent: 最终 markdownText', {
      itemId: item?.id,
      originalType: originalMarkdownTextType,
      finalType: typeof originalMarkdown,
      finalLength: originalMarkdown.length,
      finalPreview: originalMarkdown.substring(0, 200),
      wasConverted: originalMarkdownTextType !== 'string'
    });
  }
  
  if (!originalMarkdown && !hasWorkspaceChange) {
    return;
  }
  
  // 检查 markdown 中是否还有不完整的 diff 代码块（流式输出中）
  let hasIncompleteDiff = false;
  const diffStartMatches = [];
  let diffStartMatch;
  const diffStartRegex = /```diff\s*\n/g;
  while ((diffStartMatch = diffStartRegex.exec(originalMarkdown)) !== null) {
    diffStartMatches.push(diffStartMatch.index);
  }
  
  if (diffStartMatches.length > 0) {
    const lastDiffStart = diffStartMatches[diffStartMatches.length - 1];
    const afterLastDiffStart = originalMarkdown.slice(lastDiffStart + 7);
    const hasEndMarker = afterLastDiffStart.includes('```');
    hasIncompleteDiff = !hasEndMarker;
  }
  
  const markdownFragment = renderMarkdown(originalMarkdown, false);
  
  // 如果所有 diff 代码块都完整了，用 workspaceChange.files 的卡片替换 renderMarkdown 创建的卡片
  if (!hasIncompleteDiff && hasWorkspaceChange) {
    // 从原始 markdown 中提取所有 diff 代码块的文件路径（按顺序，去重）
    const diffFilePaths = [];
    const seenFilePaths = new Set(); // 用于去重
    const codeBlockRegex = /```diff\s*\n([\s\S]*?)```/g;
    let diffMatch;
    while ((diffMatch = codeBlockRegex.exec(originalMarkdown)) !== null) {
      const filePath = extractFilePathFromDiff(diffMatch[1]);
      if (filePath && filePath !== 'unknown') {
        const normalizedPath = filePath.replace(/^[\/\\]+/, '');
        // 避免重复添加相同的文件路径
        if (!seenFilePaths.has(filePath) && !seenFilePaths.has(normalizedPath)) {
          diffFilePaths.push(filePath);
          seenFilePaths.add(filePath);
          seenFilePaths.add(normalizedPath);
        }
      }
    }
    
    // 创建文件路径到文件的映射（使用第一个匹配的文件，避免重复）
    const fileMap = new Map();
    const usedFiles = new Set(); // 跟踪已使用的文件
    item.workspaceChange.files.forEach(file => {
      const normalizedPath = file.filePath.replace(/^[\/\\]+/, '');
      // 只有当文件还没有被使用时才添加到 Map
      if (!usedFiles.has(file.filePath) && !usedFiles.has(normalizedPath)) {
        fileMap.set(file.filePath, file);
        fileMap.set(normalizedPath, file);
        usedFiles.add(file.filePath);
        usedFiles.add(normalizedPath);
      }
    });
    
    // 从 markdownFragment 中按顺序提取元素，用 workspaceChange 的卡片替换卡片占位符
    // 使用文件路径匹配，而不是索引匹配，避免顺序不一致的问题
    const orderedElements = [];
    
    if (markdownFragment.hasChildNodes()) {
      const children = Array.from(markdownFragment.childNodes);
      children.forEach(child => {
        // 只检查直接子元素是否为 workspace-change-card，不使用 querySelector 避免匹配嵌套元素
        if (child.nodeType === Node.ELEMENT_NODE && 
            child.classList.contains('workspace-change-card')) {
          // 从占位卡片中提取文件路径（renderMarkdown 创建的卡片应该包含正确的文件路径）
          const placeholderPathEl = child.querySelector('.workspace-change-file__path');
          const placeholderFilePath = placeholderPathEl ? placeholderPathEl.textContent.trim() : null;
          
          // 尝试从占位卡片中提取文件路径，如果失败则使用 diffFilePaths 的顺序匹配
          let file = null;
          if (placeholderFilePath) {
            // 优先使用占位卡片中的文件路径进行匹配
            file = fileMap.get(placeholderFilePath) || fileMap.get(placeholderFilePath.replace(/^[\/\\]+/, ''));
          }
          
          // 如果占位卡片中没有文件路径，或者匹配失败，尝试使用 diffFilePaths 的顺序匹配（向后兼容）
          if (!file && diffFilePaths.length > 0) {
            // 找到当前卡片在 markdownFragment 中的索引
            const cardIndex = Array.from(markdownFragment.querySelectorAll('.workspace-change-card')).indexOf(child);
            if (cardIndex >= 0 && cardIndex < diffFilePaths.length) {
              const filePath = diffFilePaths[cardIndex];
              file = fileMap.get(filePath) || fileMap.get(filePath.replace(/^[\/\\]+/, ''));
            }
          }
          
          if (file) {
            // 找到匹配的文件，用完整卡片替换占位卡片
            const cardContainer = document.createElement('div');
            cardContainer.className = 'workspace-change-card';
            cardContainer.append(createWorkspaceChangeFile(item, file));
            orderedElements.push(cardContainer);
          } else {
            // 如果找不到对应的文件，保留原始卡片（占位卡片）
            orderedElements.push(child);
          }
        } else {
          orderedElements.push(child);
        }
      });
    }
    
    let currentTextContainer = null;
    
    orderedElements.forEach(element => {
      // 只检查直接元素是否为 workspace-change-card，不使用 querySelector 避免匹配嵌套元素
      const isCard = element.nodeType === Node.ELEMENT_NODE && 
                     element.classList && 
                     element.classList.contains('workspace-change-card');
      
      if (isCard) {
        if (currentTextContainer) {
          if (hasRealContent(currentTextContainer)) {
            bubble.append(currentTextContainer);
          }
          currentTextContainer = null;
        }
        bubble.append(element);
      } else {
        if (!currentTextContainer) {
          currentTextContainer = document.createElement('div');
          currentTextContainer.className = 'bubble-text';
        }
        currentTextContainer.append(element);
      }
    });
    
    if (currentTextContainer) {
      if (hasRealContent(currentTextContainer)) {
        bubble.append(currentTextContainer);
      }
    }
    
    // 如果有多个文件，在右下角添加全局的 keepAll/UndoAll 按钮
    const allCards = bubble.querySelectorAll('.workspace-change-card');
    if (allCards.length > 1 && item.workspaceChange?.files && item.workspaceChange.files.length > 1) {
      // 移除已存在的全局操作按钮（如果存在）
      const existingGlobalActions = bubble.querySelector('.workspace-change-global-actions');
      if (existingGlobalActions) {
        existingGlobalActions.remove();
      }
      
      const globalActionsContainer = document.createElement('div');
      globalActionsContainer.className = 'workspace-change-global-actions';
      globalActionsContainer.style.cssText = 'display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.08);';
      
      const keepAllBtn = document.createElement('button');
      keepAllBtn.className = 'workspace-change-file__action';
      keepAllBtn.textContent = '保留所有变更';
      keepAllBtn.title = '保留所有文件的变更';
      keepAllBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        // 对所有文件卡片执行 keepAll
        allCards.forEach(card => {
          const fileCard = card.querySelector('.workspace-change-file');
          if (fileCard && !fileCard.classList.contains('workspace-change-file--accepted') && !fileCard.classList.contains('workspace-change-file--rejected')) {
            const codeBlock = fileCard.querySelector('.code-block');
            if (codeBlock) {
              const allAddedLines = codeBlock.querySelectorAll('.code-line.added');
              const allRemovedLines = codeBlock.querySelectorAll('.code-line.removed');
              allAddedLines.forEach(lineEl => {
                lineEl.classList.add('line-kept');
                lineEl.classList.remove('line-undoed');
                const keepBtn = lineEl.querySelector('.code-line__action--keep');
                const undoBtn = lineEl.querySelector('.code-line__action--undo');
                if (keepBtn) keepBtn.disabled = true;
                if (undoBtn) undoBtn.disabled = false;
              });
              allRemovedLines.forEach(lineEl => {
                lineEl.classList.add('line-undoed');
                lineEl.classList.remove('line-kept');
                const keepBtn = lineEl.querySelector('.code-line__action--keep');
                const undoBtn = lineEl.querySelector('.code-line__action--undo');
                if (keepBtn) keepBtn.disabled = false;
                if (undoBtn) undoBtn.disabled = true;
              });
            }
          }
        });
      });
      
      const undoAllBtn = document.createElement('button');
      undoAllBtn.className = 'workspace-change-file__action';
      undoAllBtn.textContent = '撤销所有变更';
      undoAllBtn.title = '撤销所有文件的变更';
      undoAllBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        // 对所有文件卡片执行 undoAll
        allCards.forEach(card => {
          const fileCard = card.querySelector('.workspace-change-file');
          if (fileCard && !fileCard.classList.contains('workspace-change-file--accepted') && !fileCard.classList.contains('workspace-change-file--rejected')) {
            const codeBlock = fileCard.querySelector('.code-block');
            if (codeBlock) {
              const allAddedLines = codeBlock.querySelectorAll('.code-line.added');
              const allRemovedLines = codeBlock.querySelectorAll('.code-line.removed');
              allAddedLines.forEach(lineEl => {
                lineEl.classList.add('line-undoed');
                lineEl.classList.remove('line-kept');
                const keepBtn = lineEl.querySelector('.code-line__action--keep');
                const undoBtn = lineEl.querySelector('.code-line__action--undo');
                if (keepBtn) keepBtn.disabled = false;
                if (undoBtn) undoBtn.disabled = true;
              });
              allRemovedLines.forEach(lineEl => {
                lineEl.classList.add('line-kept');
                lineEl.classList.remove('line-undoed');
                const keepBtn = lineEl.querySelector('.code-line__action--keep');
                const undoBtn = lineEl.querySelector('.code-line__action--undo');
                if (keepBtn) keepBtn.disabled = true;
                if (undoBtn) undoBtn.disabled = false;
              });
            }
          }
        });
      });
      
      globalActionsContainer.append(keepAllBtn, undoAllBtn);
      bubble.append(globalActionsContainer);
    }
  } else {
    // 流式输出中，直接使用 renderMarkdown 的结果
    if (markdownFragment.hasChildNodes() || originalMarkdown.trim()) {
      const textContainer = document.createElement('div');
      textContainer.className = 'bubble-text';
      textContainer.append(markdownFragment);
      bubble.append(textContainer);
    }
  }
}



