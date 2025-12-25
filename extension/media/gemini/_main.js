const vscode = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;
const root = document.getElementById('chat-root');

const CODE_PREVIEW_LINE_COUNT = 10;
const ICON_SVGS = {
  accept:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 11.5L3 8l1.4-1.4 2.1 2.1 5.1-5.1L13 5.1z" fill="currentColor"/></svg>',
  reject:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.2 4.2L5.6 2.8 8 5.2l2.4-2.4 1.4 1.4L9.4 6.6l2.4 2.4-1.4 1.4L8 8l-2.4 2.4-1.4-1.4L6.6 6.6z" fill="currentColor"/></svg>',
  copy:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2h7v9h-2v3H4V5h2zm4 9H6V4h4zM3 6H1v9h7v-2H3z" fill="currentColor"/></svg>'
};
const historyEl = document.createElement('div');
historyEl.className = 'chat-history';

const inputRow = document.createElement('form');
inputRow.className = 'chat-input-row';
const textarea = document.createElement('textarea');
textarea.placeholder = '描述你在改的文件或问题...';
const sendBtn = document.createElement('button');
sendBtn.textContent = '发送';
sendBtn.type = 'submit';
inputRow.append(textarea, sendBtn);

root.append(historyEl, inputRow);

// 发送消息的函数
function sendMessage() {
  const value = textarea.value.trim();
  if (!value) return;
  appendBubble(value, 'USER');
  textarea.value = '';
  vscode?.postMessage({ type: 'CHAT_INPUT_SUBMITTED', input: value });
}

// 表单提交事件
inputRow.addEventListener('submit', (e) => {
  e.preventDefault();
  sendMessage();
});

// 回车键发送（Shift+Enter 换行）
textarea.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
  // Shift+Enter 允许换行（默认行为）
});

window.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg?.type) return;
  switch (msg.type) {
    case 'STREAM_CHAT_HISTORY':
      // 流式输出中，立即渲染，不使用防抖（确保实时显示）
      if (renderHistoryTimeout) {
        clearTimeout(renderHistoryTimeout);
        renderHistoryTimeout = null;
      }
      lastHistoryHash = ''; // 清除缓存，强制更新
      renderHistoryInternal(msg.history || msg.body?.history || []);
      break;
    case 'STREAM_CHAT_HISTORY_ENDED':
    case 'GET_CHAT_HISTORY_COMPLETE':
      // 流式输出结束，强制更新一次，然后清除防抖
      if (renderHistoryTimeout) {
        clearTimeout(renderHistoryTimeout);
        renderHistoryTimeout = null;
      }
      lastHistoryHash = ''; // 清除缓存，强制更新
      renderHistoryInternal(msg.history || msg.body?.history || []);
      break;
    case 'WORKSPACE_CHANGE_APPLIED':
      // 更新对应文件卡片的状态
      if (msg.files && Array.isArray(msg.files)) {
        msg.files.forEach(filePath => {
          updateFileCardState(filePath, msg.success ? 'accepted' : 'pending', msg.chatSectionId);
        });
      }
      appendBubble(
        msg.success ? '已应用更改' : `应用更改失败：${msg.errorMessage ?? ''}`,
        'ASSISTANT'
      );
      break;
    case 'WORKSPACE_CHANGE_REJECTED':
      // 更新对应文件卡片的状态
      if (msg.files && Array.isArray(msg.files)) {
        msg.files.forEach(filePath => {
          updateFileCardState(filePath, 'rejected', msg.chatSectionId);
        });
      }
      break;
    default:
      break;
  }
});

// 防抖：避免频繁更新
let renderHistoryTimeout = null;
let lastHistoryHash = '';

function renderHistory(history = []) {
  // 计算历史记录的哈希，如果内容没有变化，直接返回
  const historyHash = getHistoryHash(history);
  if (historyHash === lastHistoryHash) {
    // 内容没有变化，只更新滚动位置
    historyEl.scrollTop = historyEl.scrollHeight;
    return;
  }
  lastHistoryHash = historyHash;
  
  // 清除之前的防抖定时器
  if (renderHistoryTimeout) {
    clearTimeout(renderHistoryTimeout);
    renderHistoryTimeout = null;
  }
  
  // 防抖：延迟执行，避免频繁更新
  renderHistoryTimeout = setTimeout(() => {
    renderHistoryInternal(history);
    renderHistoryTimeout = null;
  }, 50);
}

function renderHistoryInternal(history = []) {
  // 增量更新：只更新变化的部分，避免清空所有内容导致卡片闪烁
  const existingBubbles = new Map();
  const currentBubbles = Array.from(historyEl.children);
  
  // 建立现有气泡的映射（使用 item.id 作为唯一键，避免用户消息和系统消息使用相同 chatSectionId 时相互覆盖）
  currentBubbles.forEach(bubble => {
    // 优先使用 item.id，如果没有则使用 chatSectionId + entity 组合
    const bubbleId = bubble.getAttribute('data-item-id');
    const chatSectionId = bubble.getAttribute('data-chat-section-id');
    const entity = bubble.classList.contains('user') ? 'USER' : 'ASSISTANT';
    
    // 使用唯一键：优先使用 item.id，否则使用 chatSectionId + entity
    const uniqueKey = bubbleId || (chatSectionId ? `${chatSectionId}-${entity}` : null);
    if (uniqueKey) {
      existingBubbles.set(uniqueKey, bubble);
    }
  });
  
  // 创建新的气泡列表（按顺序）
  const newBubbles = [];
  
  // 按顺序处理历史记录
  history.forEach((item) => {
    // 对于用户消息，即使 markdownText 为空也要显示（至少显示占位符）
    // 对于系统消息，如果没有 markdownText 也没有 workspaceChange，则跳过
    const isUserMessage = item?.entity === 'USER';
    const hasContent = item?.markdownText || (item?.workspaceChange && Array.isArray(item.workspaceChange.files) && item.workspaceChange.files.length > 0);
    
    if (!isUserMessage && !hasContent) return;
    
    // 修复：使用 item.id 作为唯一键，避免用户消息和系统消息使用相同 chatSectionId 时相互覆盖
    const itemId = item.id || '';
    const chatSectionId = item.chatSectionId || '';
    const uniqueKey = itemId || (chatSectionId ? `${chatSectionId}-${item.entity}` : '');
    const existingBubble = uniqueKey ? existingBubbles.get(uniqueKey) : null;
    
    // 检查内容是否变化（使用更精确的哈希）
    // 对于用户消息，如果 markdownText 为空，使用特殊哈希
    const markdownText = item.markdownText || '';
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
        // 设置唯一标识符，优先使用 item.id
        if (itemId) {
          bubble.setAttribute('data-item-id', itemId);
        }
        // 设置 chatSectionId（用于其他功能，如文件卡片状态更新）
        if (chatSectionId) {
          bubble.setAttribute('data-chat-section-id', chatSectionId);
        }
        // 设置内容哈希，用于检测内容是否变化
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

// 计算历史记录的哈希（用于快速检测是否有变化）
function getHistoryHash(history) {
  if (!history || history.length === 0) return 'empty';
  return history.map(item => {
    const text = item?.markdownText || '';
    const files = item?.workspaceChange?.files?.length || 0;
    return `${text.length}-${files}`;
  }).join('|');
}

// 更新现有气泡的内容
function updateBubbleContent(bubble, item) {
  // 移除旧的内容（保留 meta）
  const meta = bubble.querySelector('.bubble-meta');
  const oldTextContainers = bubble.querySelectorAll('.bubble-text');
  const oldDiffBlocks = bubble.querySelectorAll('.workspace-change-card');
  
  // 清空气泡内容（除了 meta）
  oldTextContainers.forEach(container => container.remove());
  oldDiffBlocks.forEach(block => block.remove());
  
  // 对于用户消息，直接更新文本
  if (item.entity === 'USER') {
    const userText = (item.markdownText || '').trim();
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
  const originalMarkdown = (item?.markdownText || '').trim();
  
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
  
  // 使用 renderMarkdown 处理，保持原始顺序
  const markdownFragment = renderMarkdown(originalMarkdown, false);
  
  // 如果所有 diff 代码块都完整了，用 workspaceChange.files 的卡片替换 renderMarkdown 创建的卡片
  if (!hasIncompleteDiff && hasWorkspaceChange) {
    // 首先，从原始 markdown 中提取所有 diff 代码块的文件路径（按顺序）
    const diffFilePaths = [];
    const codeBlockRegex = /```diff\s*\n([\s\S]*?)```/g;
    let diffMatch;
    while ((diffMatch = codeBlockRegex.exec(originalMarkdown)) !== null) {
      const filePath = extractFilePathFromDiff(diffMatch[1]);
      if (filePath && filePath !== 'unknown') {
        diffFilePaths.push(filePath);
      }
    }
    
    // 创建一个文件路径到文件的映射
    const fileMap = new Map();
    item.workspaceChange.files.forEach(file => {
      const normalizedPath = file.filePath.replace(/^[\/\\]+/, '');
      fileMap.set(file.filePath, file);
      fileMap.set(normalizedPath, file);
    });
    
    // 从 markdownFragment 中按顺序提取元素，用 workspaceChange 的卡片替换卡片占位符
    const orderedElements = [];
    let cardIndex = 0;
    
    if (markdownFragment.hasChildNodes()) {
      const children = Array.from(markdownFragment.childNodes);
      children.forEach(child => {
        // 检查是否是卡片容器
        if (child.nodeType === Node.ELEMENT_NODE && 
            (child.classList.contains('workspace-change-card') || 
             child.querySelector('.workspace-change-card'))) {
          // 根据 markdown 中的顺序，找到对应的文件并创建卡片
          if (cardIndex < diffFilePaths.length) {
            const filePath = diffFilePaths[cardIndex];
            const file = fileMap.get(filePath) || fileMap.get(filePath.replace(/^[\/\\]+/, ''));
            if (file) {
              const cardContainer = document.createElement('div');
              cardContainer.className = 'workspace-change-card';
              cardContainer.append(createWorkspaceChangeFile(item, file));
              orderedElements.push(cardContainer);
            } else {
              // 如果找不到对应的文件，保留原始卡片
              orderedElements.push(child);
            }
          } else {
            // 如果超出范围，保留原始卡片
            orderedElements.push(child);
          }
          cardIndex++;
        } else {
          // 文本节点或其他元素，保持原样
          orderedElements.push(child);
        }
      });
    }
    
    // 按顺序添加到气泡：文本和卡片混合，保持原始顺序
    let currentTextContainer = null;
    
    orderedElements.forEach(element => {
      const isCard = element.nodeType === Node.ELEMENT_NODE && 
                     (element.classList.contains('workspace-change-card') || 
                      element.querySelector('.workspace-change-card'));
      
      if (isCard) {
        // 如果是卡片，先关闭当前的 textContainer（如果有实际内容）
        if (currentTextContainer) {
          // 检查是否有实际文本内容（不仅仅是空的 <p> 标签）
          const hasRealContent = Array.from(currentTextContainer.childNodes).some(node => {
            if (node.nodeType === Node.TEXT_NODE) {
              return node.textContent.trim().length > 0;
            } else if (node.nodeType === Node.ELEMENT_NODE) {
              // 对于元素节点（如 <p>），检查其文本内容
              return node.textContent.trim().length > 0;
            }
            return false;
          });
          
          if (hasRealContent) {
            bubble.append(currentTextContainer);
          }
          currentTextContainer = null;
        }
        // 添加卡片
        bubble.append(element);
      } else {
        // 如果是文本节点或其他元素，添加到 textContainer
        if (!currentTextContainer) {
          currentTextContainer = document.createElement('div');
          currentTextContainer.className = 'bubble-text';
        }
        currentTextContainer.append(element);
      }
    });
    
    // 如果还有未关闭的 textContainer，添加到气泡
    // 修复：检查 textContainer 是否有实际内容（不仅仅是空的 <p> 标签）
    if (currentTextContainer) {
      // 检查是否有实际文本内容（去除空白字符后不为空）
      const hasRealContent = Array.from(currentTextContainer.childNodes).some(node => {
        if (node.nodeType === Node.TEXT_NODE) {
          return node.textContent.trim().length > 0;
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          // 对于元素节点（如 <p>），检查其文本内容
          return node.textContent.trim().length > 0;
        }
        return false;
      });
      
      if (hasRealContent) {
        bubble.append(currentTextContainer);
      }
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

// 生成 markdown 内容的简单哈希（用于检测内容是否变化）
function getMarkdownHash(markdown) {
  // 使用内容长度和前200个字符作为哈希，更精确
  if (!markdown) return '0';
  // 也包含最后100个字符，确保能检测到末尾的变化
  const start = markdown.substring(0, 200).replace(/\s/g, '');
  const end = markdown.length > 200 ? markdown.substring(markdown.length - 100).replace(/\s/g, '') : '';
  return `${markdown.length}-${start}-${end}`;
}

function createBubble(item) {
  const bubble = document.createElement('div');
  bubble.className = `chat-bubble ${item.entity === 'USER' ? 'user' : 'assistant'}`;
  
  // 设置唯一标识符，优先使用 item.id（避免用户消息和系统消息使用相同 chatSectionId 时相互覆盖）
  const itemId = item.id || '';
  const chatSectionId = item.chatSectionId || '';
  
  if (itemId) {
    bubble.setAttribute('data-item-id', itemId);
  }
  // 设置 chatSectionId（用于其他功能，如文件卡片状态更新）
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
  
  // 对于用户消息，直接显示原始文本，不需要特殊处理
  if (item.entity === 'USER') {
    const userText = (item.markdownText || '').trim();
    if (userText) {
      const textContainer = document.createElement('div');
      textContainer.className = 'bubble-text';
      const markdownFragment = renderMarkdown(userText, false);
      textContainer.append(markdownFragment);
      bubble.append(textContainer);
    }
    // 用户消息至少显示 meta，即使没有文本内容
    return bubble;
  }
  
  // 对于系统消息（AI 回复），按照原始 markdown 顺序渲染
  // 直接使用原始 markdown，让 renderMarkdown 按照顺序处理文本和卡片
  const originalMarkdown = (item?.markdownText || '').trim();
  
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
    // 检查最后一个 ```diff 开始标记后面是否有结束标记 ```
    const lastDiffStart = diffStartMatches[diffStartMatches.length - 1];
    const afterLastDiffStart = originalMarkdown.slice(lastDiffStart + 7);
    const hasEndMarker = afterLastDiffStart.includes('```');
    hasIncompleteDiff = !hasEndMarker;
  }
  
  // 在流式输出中，直接使用 renderMarkdown 的结果（保持原始顺序）
  // 当所有代码块完整后，也用 renderMarkdown 处理，然后用 workspaceChange.files 的卡片替换
  const markdownFragment = renderMarkdown(originalMarkdown, false);
  
  // 如果所有 diff 代码块都完整了，用 workspaceChange.files 的卡片替换 renderMarkdown 创建的卡片
  if (!hasIncompleteDiff && hasWorkspaceChange) {
    // 首先，从原始 markdown 中提取所有 diff 代码块的文件路径（按顺序）
    const diffFilePaths = [];
    const codeBlockRegex = /```diff\s*\n([\s\S]*?)```/g;
    let diffMatch;
    while ((diffMatch = codeBlockRegex.exec(originalMarkdown)) !== null) {
      const filePath = extractFilePathFromDiff(diffMatch[1]);
      if (filePath && filePath !== 'unknown') {
        diffFilePaths.push(filePath);
      }
    }
    
    // 创建一个文件路径到文件的映射
    const fileMap = new Map();
    item.workspaceChange.files.forEach(file => {
      const normalizedPath = file.filePath.replace(/^[\/\\]+/, '');
      fileMap.set(file.filePath, file);
      fileMap.set(normalizedPath, file);
    });
    
    // 从 markdownFragment 中按顺序提取元素，用 workspaceChange 的卡片替换卡片占位符
    const orderedElements = [];
    let cardIndex = 0;
    
    if (markdownFragment.hasChildNodes()) {
      const children = Array.from(markdownFragment.childNodes);
      children.forEach(child => {
        // 检查是否是卡片容器
        if (child.nodeType === Node.ELEMENT_NODE && 
            (child.classList.contains('workspace-change-card') || 
             child.querySelector('.workspace-change-card'))) {
          // 根据 markdown 中的顺序，找到对应的文件并创建卡片
          if (cardIndex < diffFilePaths.length) {
            const filePath = diffFilePaths[cardIndex];
            const file = fileMap.get(filePath) || fileMap.get(filePath.replace(/^[\/\\]+/, ''));
            if (file) {
              const cardContainer = document.createElement('div');
              cardContainer.className = 'workspace-change-card';
              cardContainer.append(createWorkspaceChangeFile(item, file));
              orderedElements.push(cardContainer);
            } else {
              // 如果找不到对应的文件，保留原始卡片
              orderedElements.push(child);
            }
          } else {
            // 如果超出范围，保留原始卡片
            orderedElements.push(child);
          }
          cardIndex++;
        } else {
          // 文本节点或其他元素，保持原样
          orderedElements.push(child);
        }
      });
    }
    
    // 按顺序添加到气泡：文本和卡片混合，保持原始顺序
    // 将连续的文本节点合并到一个 textContainer 中，卡片直接添加
    let currentTextContainer = null;
    
    orderedElements.forEach(element => {
      const isCard = element.nodeType === Node.ELEMENT_NODE && 
                     (element.classList.contains('workspace-change-card') || 
                      element.querySelector('.workspace-change-card'));
      
      if (isCard) {
        // 如果是卡片，先关闭当前的 textContainer（如果有实际内容）
        if (currentTextContainer) {
          // 检查是否有实际文本内容（不仅仅是空的 <p> 标签）
          const hasRealContent = Array.from(currentTextContainer.childNodes).some(node => {
            if (node.nodeType === Node.TEXT_NODE) {
              return node.textContent.trim().length > 0;
            } else if (node.nodeType === Node.ELEMENT_NODE) {
              // 对于元素节点（如 <p>），检查其文本内容
              return node.textContent.trim().length > 0;
            }
            return false;
          });
          
          if (hasRealContent) {
            bubble.append(currentTextContainer);
          }
          currentTextContainer = null;
        }
        // 添加卡片
        bubble.append(element);
      } else {
        // 如果是文本节点或其他元素，添加到 textContainer
        if (!currentTextContainer) {
          currentTextContainer = document.createElement('div');
          currentTextContainer.className = 'bubble-text';
        }
        currentTextContainer.append(element);
      }
    });
    
    // 如果还有未关闭的 textContainer，添加到气泡
    // 修复：检查 textContainer 是否有实际内容（不仅仅是空的 <p> 标签）
    if (currentTextContainer) {
      // 检查是否有实际文本内容（去除空白字符后不为空）
      const hasRealContent = Array.from(currentTextContainer.childNodes).some(node => {
        if (node.nodeType === Node.TEXT_NODE) {
          return node.textContent.trim().length > 0;
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          // 对于元素节点（如 <p>），检查其文本内容
          return node.textContent.trim().length > 0;
        }
        return false;
      });
      
      if (hasRealContent) {
        bubble.append(currentTextContainer);
      }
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
  
  // 确保用户消息始终显示（至少显示 meta）
  if (item.entity === 'USER') {
    // 用户消息至少显示 meta，即使没有文本内容
    return bubble;
  }

  // 对于系统消息，如果既没有文本也没有卡片，不显示这个气泡
  if (!bubble.querySelector('.bubble-text') && !bubble.querySelector('.workspace-change-card')) {
    return null;
  }

  return bubble;
}

function createDiffBlock(historyItem) {
  const container = document.createElement('div');
  container.className = 'workspace-change-card';
  historyItem.workspaceChange.files.forEach((file) => {
    container.append(createWorkspaceChangeFile(historyItem, file));
  });
  return container;
}

function createWorkspaceChangeFile(historyItem, file) {
  const section = document.createElement('section');
  section.className = 'workspace-change-file';
  
  // 存储文件路径作为数据属性，用于后续更新状态
  section.setAttribute('data-file-path', file.filePath);
  section.setAttribute('data-chat-section-id', historyItem.chatSectionId || '');
  
  // 检查文件是否已经被接受或拒绝，如果是，直接设置状态
  if (file.accepted) {
    section.setAttribute('data-action-state', 'accepted');
    section.classList.add('workspace-change-file--accepted');
  } else if (file.rejected) {
    section.setAttribute('data-action-state', 'rejected');
    section.classList.add('workspace-change-file--rejected');
  }

  const header = document.createElement('div');
  header.className = 'workspace-change-file__header';

  const headerLeft = document.createElement('div');
  headerLeft.className = 'workspace-change-file__header-left';

  const diffText = (file.diffText || buildFallbackDiff(file)).trimEnd();

  const status = detectFileStatus(diffText, file);
  section.classList.add(`workspace-change-file--${status}`);

  // GitHub 风格：左侧大状态图标
  const statusIcon = document.createElement('div');
  statusIcon.className = `workspace-change-file__status-icon workspace-change-file__status-icon--${status}`;
  // 如果文件已经被接受或拒绝，显示相应的状态图标
  if (file.accepted) {
    statusIcon.textContent = '✓';
    statusIcon.classList.add('workspace-change-file__status-icon--accepted');
    statusIcon.setAttribute('aria-label', '已接受');
  } else if (file.rejected) {
    statusIcon.textContent = '✗';
    statusIcon.classList.add('workspace-change-file__status-icon--rejected');
    statusIcon.setAttribute('aria-label', '已拒绝');
  } else {
    statusIcon.textContent = { added: 'A', deleted: 'D', modified: 'M' }[status] || 'M';
    statusIcon.setAttribute('aria-label', { added: '新增', deleted: '删除', modified: '修改' }[status] || '修改');
  }

  // 第一行：状态图标 + 语言标签 + 文件路径 + 统计信息 + 操作按钮
  const titleRow = document.createElement('div');
  titleRow.className = 'workspace-change-file__title-row';

  // 语言标签
  const langChip = document.createElement('span');
  langChip.className = 'workspace-change-file__lang';
  langChip.textContent = (file.language || 'text').toUpperCase();

  const titlePath = document.createElement('button');
  titlePath.type = 'button';
  titlePath.className = 'workspace-change-file__path';
  titlePath.textContent = file.filePath;
  titlePath.addEventListener('click', (event) => {
    event.stopPropagation();
    vscode?.postMessage({
      type: 'OPEN_FILE_IN_EDITOR',
      filePath: file.filePath
    });
  });

  const diffStats = calculateDiffStats(diffText);
  const stats = document.createElement('div');
  stats.className = 'workspace-change-file__stats';
  stats.innerHTML = `
    <span class="stats-added">+${diffStats.added}</span>
    <span class="stats-removed">-${diffStats.removed}</span>
  `;

  titleRow.append(statusIcon, langChip, titlePath, stats);

  headerLeft.append(titleRow);

  const actions = document.createElement('div');
  actions.className = 'workspace-change-file__actions';

  const acceptBtn = createFileActionButton('accept', 'accept', '接受更改');
  // 如果文件已经被接受或拒绝，禁用按钮
  if (file.accepted || file.rejected) {
    acceptBtn.disabled = true;
    acceptBtn.classList.add('workspace-change-file__action--disabled');
  } else {
    acceptBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      // 立即更新UI状态，防止二次点击
      updateFileActionState(section, 'accepted');
      vscode?.postMessage({
        type: 'APPLY_WORKSPACE_CHANGE',
        chatSectionId: historyItem.chatSectionId,
        files: [file]
      });
    });
  }

  const rejectBtn = createFileActionButton('reject', 'reject', '拒绝更改');
  // 如果文件已经被接受或拒绝，禁用按钮
  if (file.accepted || file.rejected) {
    rejectBtn.disabled = true;
    rejectBtn.classList.add('workspace-change-file__action--disabled');
  } else {
    rejectBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      // 立即更新UI状态，防止二次点击
      updateFileActionState(section, 'rejected');
      vscode?.postMessage({
        type: 'REJECT_WORKSPACE_CHANGE',
        chatSectionId: historyItem.chatSectionId,
        files: [file]
      });
    });
  }

  const copyBtn = createFileActionButton('copy', 'copy', '复制 diff');
  copyBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(diffText);
  });

  actions.append(acceptBtn, rejectBtn, copyBtn);

  header.append(headerLeft, actions);

  const body = document.createElement('div');
  body.className = 'workspace-change-file__body';
  const codeBlock = createCodeBlock('diff', diffText);
  body.append(codeBlock);

  // 展开/收起按钮 - 放在底部
  const summary = document.createElement('div');
  summary.className = 'workspace-change-file__summary';
  
  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'workspace-change-file__toggle';
  toggleBtn.innerHTML = '<span class="toggle-icon" aria-hidden="true">▾</span>';
  toggleBtn.setAttribute('aria-label', '展开 diff');

  summary.append(toggleBtn);

  function updateToggleState(collapsed) {
    section.classList.toggle('workspace-change-file--collapsed', collapsed);
    toggleBtn.classList.toggle('is-expanded', !collapsed);
    toggleBtn.setAttribute('aria-label', collapsed ? '展开 diff' : '收起 diff');
    if (typeof codeBlock.setCollapsed === 'function') {
      codeBlock.setCollapsed(collapsed);
    }
  }

  const handleToggle = () => {
    const nextState = !section.classList.contains('workspace-change-file--collapsed');
    updateToggleState(nextState);
  };

  toggleBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    handleToggle();
  });

  summary.addEventListener('click', () => {
    handleToggle();
  });

  section.append(header, body, summary);
  // 默认展开，显示前10行代码
  updateToggleState(false);
  return section;
}

function createFileActionButton(iconKey, type, tooltip) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ghost-button workspace-change-file__action workspace-change-file__action--${type}`;
  btn.setAttribute('data-action-type', type);
  const iconWrapper = document.createElement('span');
  iconWrapper.className = 'workspace-change-file__action-icon';
  iconWrapper.innerHTML = ICON_SVGS[iconKey] || '';
  btn.append(iconWrapper);
  if (tooltip) {
    btn.title = tooltip;
  }
  return btn;
}

/**
 * 更新文件操作状态（接受/拒绝后）
 */
function updateFileActionState(section, actionState) {
  // 添加状态类
  section.classList.add(`workspace-change-file--${actionState}`);
  section.setAttribute('data-action-state', actionState);
  
  // 禁用所有操作按钮
  const actions = section.querySelector('.workspace-change-file__actions');
  if (actions) {
    const buttons = actions.querySelectorAll('button');
    buttons.forEach(btn => {
      btn.disabled = true;
      btn.classList.add('workspace-change-file__action--disabled');
    });
  }
  
  // 更新状态图标
  const statusIcon = section.querySelector('.workspace-change-file__status-icon');
  if (statusIcon) {
    if (actionState === 'accepted') {
      statusIcon.textContent = '✓';
      statusIcon.classList.add('workspace-change-file__status-icon--accepted');
      statusIcon.setAttribute('aria-label', '已接受');
    } else if (actionState === 'rejected') {
      statusIcon.textContent = '✗';
      statusIcon.classList.add('workspace-change-file__status-icon--rejected');
      statusIcon.setAttribute('aria-label', '已拒绝');
    }
  }
  
  // 如果文件已经被接受或拒绝，确保状态图标正确显示
  if (actionState === 'accepted' || actionState === 'rejected') {
    // 状态已设置，无需额外操作
  }
}

/**
 * 根据文件路径更新文件卡片状态
 */
function updateFileCardState(filePath, actionState, chatSectionId) {
  // 查找对应的文件卡片
  const sections = document.querySelectorAll('.workspace-change-file');
  sections.forEach(section => {
    const sectionFilePath = section.getAttribute('data-file-path');
    const sectionChatId = section.getAttribute('data-chat-section-id');
    const currentState = section.getAttribute('data-action-state');
    
    // 如果已经处于最终状态（accepted 或 rejected），不再更新
    if (currentState === 'accepted' || currentState === 'rejected') {
      return;
    }
    
    // 匹配文件路径和聊天会话ID
    if (sectionFilePath === filePath && (!chatSectionId || sectionChatId === chatSectionId)) {
      updateFileActionState(section, actionState);
    }
  });
}

function buildFallbackDiff(file) {
  const normalizedPath = file.filePath || 'workspace/file';
  const headerLines = [
    `diff --git a/${normalizedPath} b/${normalizedPath}`,
    file.isNewFile ? '--- /dev/null' : `--- a/${normalizedPath}`,
    `+++ b/${normalizedPath}`
  ];
  const newContent = (file.newText || '').split('\n').map((line) => `+${line}`);
  return [...headerLines, ...newContent].join('\n');
}

function detectFileStatus(diffText = '', file = {}) {
  if (file.isNewFile || diffText.includes('--- /dev/null')) {
    return 'added';
  }
  if (diffText.includes('+++ /dev/null')) {
    return 'deleted';
  }
  return 'modified';
}

function calculateDiffStats(diffText = '') {
  if (!diffText) {
    return { total: 0, added: 0, removed: 0 };
  }
  const lines = diffText.split('\n');
  let added = 0;
  let removed = 0;
  lines.forEach((line) => {
    if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ') || line.startsWith('index ')) {
      return;
    }
    if (line.startsWith('+')) {
      added += 1;
    } else if (line.startsWith('-')) {
      removed += 1;
    }
  });
  return { total: lines.length, added, removed };
}

function extractFilePathFromDiff(diffText = '') {
  const gitDiffMatch = diffText.match(/^diff --git\s+a\/(.+?)\s+b\/(.+?)$/m);
  if (gitDiffMatch) {
    return gitDiffMatch[2].trim();
  }
  const plusMatch = diffText.match(/^\+\+\+\s+b\/(.+?)$/m);
  if (plusMatch) {
    return plusMatch[1].trim();
  }
  const minusMatch = diffText.match(/^---\s+a\/(.+?)$/m);
  if (minusMatch) {
    return minusMatch[1].trim();
  }
  return 'unknown';
}

function detectLanguageFromPath(filePath = '') {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  const extMap = {
    js: 'javascript', ts: 'typescript', py: 'python', java: 'java',
    cpp: 'cpp', c: 'c', cs: 'csharp', go: 'go', rs: 'rust',
    php: 'php', rb: 'ruby', swift: 'swift', kt: 'kotlin',
    html: 'html', css: 'css', json: 'json', xml: 'xml',
    yaml: 'yaml', yml: 'yaml', md: 'markdown', sh: 'bash'
  };
  return extMap[ext] || 'text';
}

function createDiffCardFromCodeBlock(diffText = '') {
  const filePath = extractFilePathFromDiff(diffText);
  const language = detectLanguageFromPath(filePath);
  const status = detectFileStatus(diffText);
  const diffStats = calculateDiffStats(diffText);
  
  const section = document.createElement('section');
  section.className = `workspace-change-file workspace-change-file--${status}`;
  
  const header = document.createElement('div');
  header.className = 'workspace-change-file__header';
  
  const headerLeft = document.createElement('div');
  headerLeft.className = 'workspace-change-file__header-left';
  
  // GitHub 风格：左侧大状态图标
  const statusIcon = document.createElement('div');
  statusIcon.className = `workspace-change-file__status-icon workspace-change-file__status-icon--${status}`;
  statusIcon.textContent = { added: 'A', deleted: 'D', modified: 'M' }[status] || 'M';
  statusIcon.setAttribute('aria-label', { added: '新增', deleted: '删除', modified: '修改' }[status] || '修改');

  // 第一行：状态图标 + 文件路径 + 统计信息
  const titleRow = document.createElement('div');
  titleRow.className = 'workspace-change-file__title-row';
  
  // 语言标签
  const langChip = document.createElement('span');
  langChip.className = 'workspace-change-file__lang';
  langChip.textContent = language.toUpperCase();
  
  const titlePath = document.createElement('span');
  titlePath.className = 'workspace-change-file__path';
  titlePath.textContent = filePath;
  
  const stats = document.createElement('div');
  stats.className = 'workspace-change-file__stats';
  stats.innerHTML = `
    <span class="stats-added">+${diffStats.added}</span>
    <span class="stats-removed">-${diffStats.removed}</span>
  `;
  
  titleRow.append(statusIcon, langChip, titlePath, stats);
  
  headerLeft.append(titleRow);

  // 操作按钮
  const actions = document.createElement('div');
  actions.className = 'workspace-change-file__actions';

  const copyBtn = createFileActionButton('copy', 'copy', '复制 diff');
  copyBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(diffText);
  });

  const body = document.createElement('div');
  body.className = 'workspace-change-file__body';
  const codeBlock = createCodeBlock('diff', diffText);
  body.append(codeBlock);
  
  // 展开/收起按钮 - 放在底部
  const summary = document.createElement('div');
  summary.className = 'workspace-change-file__summary';
  
  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'workspace-change-file__toggle';
  toggleBtn.innerHTML = '<span class="toggle-icon" aria-hidden="true">▾</span>';
  toggleBtn.setAttribute('aria-label', '展开 diff');
  
  summary.append(toggleBtn);
  
  function updateToggleState(collapsed) {
    section.classList.toggle('workspace-change-file--collapsed', collapsed);
    toggleBtn.classList.toggle('is-expanded', !collapsed);
    toggleBtn.setAttribute('aria-label', collapsed ? '展开 diff' : '收起 diff');
    if (typeof codeBlock.setCollapsed === 'function') {
      codeBlock.setCollapsed(collapsed);
    }
  }
  
  const handleToggle = () => {
    const nextState = !section.classList.contains('workspace-change-file--collapsed');
    updateToggleState(nextState);
  };
  
  toggleBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    handleToggle();
  });
  
  summary.addEventListener('click', () => {
    handleToggle();
  });
  
  actions.append(copyBtn);
  header.append(headerLeft, actions);
  
  section.append(header, body, summary);
  // 默认展开，显示前10行代码
  updateToggleState(false);
  return section;
}

function appendBubble(text, role = 'ASSISTANT') {
  const bubble = document.createElement('div');
  bubble.className = `chat-bubble ${role === 'USER' ? 'user' : 'assistant'}`;
  bubble.textContent = text;
  historyEl.append(bubble);
}

function formatTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString();
  } catch {
    return '';
  }
}

function escapeHtml(str) {
  return (str || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

function preprocessMarkdownForDisplay(item) {
  const original = (item?.markdownText || '').trim();
  if (!original) {
    return '';
  }

  const hasWorkspaceChange = !!(item && item.workspaceChange && Array.isArray(item.workspaceChange.files) && item.workspaceChange.files.length > 0);
  let text = original;

  // 无论是否有 workspaceChange，都要删除完整的 ```diff 代码块
  // 因为 renderMarkdown 会处理它们并创建卡片，避免重复显示
  // 注意：正则表达式只匹配完整的代码块（包含结束标记 ```），
  // 所以不完整的代码块（还在流式输出中）不会被匹配，会保留在文本中
  // 这样 renderMarkdown 可以检测到不完整的代码块并创建卡片占位符
  text = text.replace(/```diff\s*\n([\s\S]*?)```/gi, (match, diffContent) => {
    // 如果能匹配到，说明代码块已经完整（有开始和结束标记）
    // 检查是否包含有效的文件路径
    const filePath = extractFilePathFromDiff(diffContent);
    if (filePath && filePath !== 'unknown') {
      // 完整的 diff 代码块，删除（renderMarkdown 会创建卡片）
      return '';
    }
    // 如果没有有效的文件路径，保留（可能是格式不正确的 diff）
    return match;
  });
  
  // 不删除不完整的 diff 代码块（只有开始标记，没有结束标记）
  // 这样 renderMarkdown 可以检测到它们并创建卡片占位符，实时更新内容

  if (hasWorkspaceChange) {
    // 1) 移除“语言：/文件：”元信息行（避免和卡片重复）
    text = text.replace(/^[ \t]*语言[:：].*$/gm, '');
    text = text.replace(/^[ \t]*文件[:：].*$/gm, '');

    // 2) 构建已解析文件的路径集合（用于精确匹配）
    const parsedFilePaths = new Set();
    if (item.workspaceChange?.files) {
      item.workspaceChange.files.forEach((file) => {
        if (file.filePath) {
          parsedFilePaths.add(file.filePath);
          // 也添加标准化路径（去除前导斜杠）
          const normalized = file.filePath.replace(/^[\/\\]+/, '');
          if (normalized !== file.filePath) {
            parsedFilePaths.add(normalized);
          }
        }
      });
    }

    // 3) 删除所有已解析的 diff 代码块（已经在上面统一处理了，这里只处理特殊情况）
    // 注意：完整的 diff 代码块已经在上面统一删除了，这里主要处理裸 diff 文本

    // 4) 移除裸 diff 文本块（以 diff --git 开头，且不在代码块中的文本）
    // 但只删除那些已经在 workspaceChange.files 中的
    const lines = text.split('\n');
    const output = [];
    let inDiff = false;
    let currentDiffLines = [];
    let currentDiffStartIndex = -1;

    const isDiffHeader = (line) => /^diff --git\s+/i.test(line);
    const isDiffBodyLine = (line) =>
      /^(diff --git\s+|index\s+|@@ |--- |\+\+\+ |\+|-| )[^\r\n]*/.test(line);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      if (!inDiff && isDiffHeader(line)) {
        inDiff = true;
        currentDiffStartIndex = i;
        currentDiffLines = [line];
        continue;
      }

      if (inDiff) {
        currentDiffLines.push(line);
        
        if (line.trim() === '') {
          // 空行视为 diff 结束
          const diffText = currentDiffLines.join('\n');
          const filePath = extractFilePathFromDiff(diffText);
          const normalizedPath = filePath.replace(/^[\/\\]+/, '');
          
          // 只删除已解析的裸 diff
          if (parsedFilePaths.has(filePath) || parsedFilePaths.has(normalizedPath)) {
            // 删除这个裸 diff
            inDiff = false;
            currentDiffLines = [];
            continue;
          } else {
            // 保留未解析的裸 diff（虽然不应该有，但以防万一）
            output.push(...currentDiffLines);
            inDiff = false;
            currentDiffLines = [];
            continue;
          }
        }
        
        if (!isDiffBodyLine(line)) {
          // 遇到非 diff 行，结束 diff
          const diffText = currentDiffLines.join('\n');
          const filePath = extractFilePathFromDiff(diffText);
          const normalizedPath = filePath.replace(/^[\/\\]+/, '');
          
          if (parsedFilePaths.has(filePath) || parsedFilePaths.has(normalizedPath)) {
            // 删除这个裸 diff
            inDiff = false;
            currentDiffLines = [];
          } else {
            // 保留
            output.push(...currentDiffLines);
            inDiff = false;
            currentDiffLines = [];
          }
          // 输出当前行
          output.push(line);
        }
      } else {
        output.push(line);
      }
    }

    // 处理最后可能残留的 diff
    if (inDiff && currentDiffLines.length > 0) {
      const diffText = currentDiffLines.join('\n');
      const filePath = extractFilePathFromDiff(diffText);
      const normalizedPath = filePath.replace(/^[\/\\]+/, '');
      
      if (!parsedFilePaths.has(filePath) && !parsedFilePaths.has(normalizedPath)) {
        output.push(...currentDiffLines);
      }
    }

    text = output.join('\n').trim();
  }

  // 无论是否有 workspaceChange，都返回处理后的文本
  // renderMarkdown 会处理所有 ```diff 代码块并创建卡片
  return text;
}

function renderMarkdown(markdown = '', skipDiffCards = false) {
  const fragment = document.createDocumentFragment();
  if (!markdown) {
    return fragment;
  }
  
  // 如果 skipDiffCards 为 true，说明卡片已经由 createDiffBlock 创建，这里只处理文本
  // 但仍然需要处理不完整的 diff 代码块（流式输出中）

  // 改进的正则表达式：支持可选的换行符，更健壮地匹配代码块
  const codeBlockRegex = /```([\w-]+)?\s*(\n|$)([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  const processedIndices = new Set();

  // 辅助函数：检查内容是否真的是 diff 格式
  const isValidDiffContent = (content) => {
    if (!content || !content.trim()) {
      return false;
    }
    
    const lines = content.split('\n');
    let hasDiffMarker = false;
    let hasDiffLine = false;
    let nonDiffLineCount = 0;
    
    // 检查前50行（避免检查太多内容）
    const checkLines = lines.slice(0, 50);
    
    for (const line of checkLines) {
      const trimmed = line.trim();
      
      // 检查 diff 标记
      if (/^(diff --git|index\s+|@@ |--- |\+\+\+ )/.test(trimmed)) {
        hasDiffMarker = true;
      }
      
      // 检查 diff 行（+ 或 - 开头，但不是 +++ 或 ---）
      if (/^[+-]/.test(trimmed) && !/^[+-]{3}/.test(trimmed)) {
        hasDiffLine = true;
      }
      
      // 如果遇到明显的非 diff 内容（比如普通段落），增加计数
      if (trimmed && 
          !/^(diff --git|index\s+|@@ |--- |\+\+\+ |\+|-| )/.test(trimmed) &&
          trimmed.length > 20 && // 较长的行
          !trimmed.match(/^[\s\-\+]*$/) // 不只是空白和 +- 符号
      ) {
        nonDiffLineCount++;
        // 如果连续出现多个非 diff 行，可能不是 diff 格式
        if (nonDiffLineCount >= 3) {
          return false;
        }
      } else if (nonDiffLineCount > 0) {
        // 如果遇到 diff 行，重置计数
        nonDiffLineCount = 0;
      }
    }
    
    // 至少要有 diff 标记或 diff 行
    return hasDiffMarker || hasDiffLine;
  };
  
  // 找到所有不完整的 diff 代码块（按出现顺序）
  // 修复：使用更精确的正则表达式，避免重复匹配，并验证内容是否为真正的 diff 格式
  const incompleteDiffRegex = /```diff\s*\n([\s\S]*?)$/g;
  const incompleteBlocks = [];
  let incompleteMatch;
  const incompleteIndices = new Set(); // 用于跟踪已处理的不完整代码块索引
  
  // 收集所有不完整的 diff 代码块
  while ((incompleteMatch = incompleteDiffRegex.exec(markdown)) !== null) {
    const startIndex = incompleteMatch.index;
    const content = incompleteMatch[1] || '';
    
    // 避免重复处理同一个不完整代码块
    if (incompleteIndices.has(startIndex)) {
      continue;
    }
    
    // 检查这个开始标记是否已经被完整代码块处理过
    let isProcessed = false;
    for (const processedIndex of processedIndices) {
      // 检查是否在已处理的代码块范围内
      if (startIndex >= processedIndex) {
        // 检查是否在已处理代码块的结束位置之前
        const processedEnd = markdown.indexOf('```', processedIndex + 3);
        if (processedEnd > startIndex && processedEnd !== -1) {
          isProcessed = true;
          break;
        }
      }
    }
    
    if (!isProcessed) {
      // 修复：验证内容是否为真正的 diff 格式，避免将自然语言误判为 diff
      // 如果内容看起来不像 diff 格式，不将其视为不完整的 diff 代码块
      if (isValidDiffContent(content)) {
        incompleteBlocks.push({
          index: startIndex,
          content: content
        });
        incompleteIndices.add(startIndex);
      }
      // 如果内容不是 diff 格式，不添加到 incompleteBlocks，让后续的自然语言正常显示
    }
  }

  // 修复：合并处理完整代码块和不完整代码块，按它们在 markdown 中的位置顺序处理
  // 这样可以确保两个 diff 块之间的自然语言文本不会丢失
  const allBlocks = [];
  
  // 收集所有完整的代码块
  while ((match = codeBlockRegex.exec(markdown)) !== null) {
    if (match.index >= lastIndex) {
      allBlocks.push({
        type: 'complete',
        index: match.index,
        endIndex: match.index + match[0].length,
        lang: (match[1] || '').trim().toLowerCase(),
        content: (match[3] || '').trim(),
        match: match[0]
      });
    }
  }
  
  // 收集所有不完整的 diff 代码块
  incompleteBlocks.forEach((block, i) => {
    if (block.index >= lastIndex) {
      allBlocks.push({
        type: 'incomplete',
        index: block.index,
        endIndex: block.index + 7 + block.content.length, // ```diff\n + content
        content: block.content,
        incompleteIndex: i
      });
    }
  });
  
  // 按位置排序，确保按顺序处理
  allBlocks.sort((a, b) => a.index - b.index);
  
  // 按顺序处理所有代码块和它们之间的文本
  for (const block of allBlocks) {
    // 处理代码块之前的文本
    const preceding = markdown.slice(lastIndex, block.index);
    if (preceding.length > 0 && preceding.trim()) {
      fragment.append(createParagraph(preceding));
    }
    
    // 处理代码块本身
    if (block.type === 'complete') {
      const lang = block.lang;
      const codeContent = block.content;
      
      if (lang === 'diff') {
        // 如果 skipDiffCards 为 true，说明卡片已经由 createDiffBlock 创建，这里跳过
        // 但仍然需要处理不完整的 diff 代码块（流式输出中）
        if (!skipDiffCards && codeContent) {
          // 为 diff 代码块创建卡片包装
          const card = document.createElement('div');
          card.className = 'workspace-change-card';
          card.append(createDiffCardFromCodeBlock(codeContent));
          fragment.append(card);
        }
        // 如果 skipDiffCards 为 true，不创建卡片，但也不显示内容（已由 createDiffBlock 处理）
      } else {
        fragment.append(createCodeBlock(block.lang || '', codeContent));
      }
      lastIndex = block.endIndex;
      processedIndices.add(block.index);
    } else {
      // 处理不完整的 diff 代码块
      if (block.content.trim()) {
        // 创建不完整的卡片占位符（即使 skipDiffCards 为 true，也要处理流式输出中的不完整代码块）
        const card = document.createElement('div');
        card.className = 'workspace-change-card';
        card.setAttribute('data-incomplete', 'true');
        card.setAttribute('data-incomplete-index', block.incompleteIndex.toString());
        card.append(createDiffCardFromCodeBlock(block.content));
        fragment.append(card);
      }
      lastIndex = block.endIndex;
    }
  }

  // 处理剩余的文本（在所有代码块之后的内容，如果有的话）
  if (lastIndex < markdown.length) {
    const remaining = markdown.slice(lastIndex);
    // 只要 remaining 不为空且包含非空白字符，就创建段落
    if (remaining.length > 0 && remaining.trim()) {
      fragment.append(createParagraph(remaining));
    }
  }

  return fragment;
}

function createParagraph(text) {
  const paragraph = document.createElement('p');
  paragraph.innerHTML = escapeHtml(text).replace(/\n/g, '<br>');
  return paragraph;
}

function createCodeBlock(rawLang = '', rawCode = '') {
  const language = rawLang?.trim() || 'text';
  const isDiff = language.toLowerCase() === 'diff';
  const codeBlock = document.createElement('div');
  codeBlock.className = `code-block${isDiff ? ' code-block--diff' : ''}`;

  const toolbar = document.createElement('div');
  toolbar.className = 'code-block__toolbar';
  const langLabel = document.createElement('span');
  langLabel.className = 'code-block__lang';
  langLabel.textContent = language.toUpperCase();

  const lineIndicator = document.createElement('span');
  lineIndicator.className = 'code-block__line-indicator';

  const actions = document.createElement('div');
  actions.className = 'code-block__actions';

  const toggleBtn = document.createElement('button');
  toggleBtn.className = 'code-block__button code-block__toggle';
  toggleBtn.type = 'button';
  const toggleIcon = document.createElement('span');
  toggleIcon.className = 'code-block__toggle-icon';
  toggleIcon.textContent = '▾';
  toggleBtn.append(toggleIcon);
  actions.append(toggleBtn);

  toolbar.append(langLabel, lineIndicator, actions);

  const body = document.createElement('div');
  body.className = 'code-block__body';
  const pre = document.createElement('pre');
  const codeEl = document.createElement('code');
  const fadeOverlay = document.createElement('div');
  fadeOverlay.className = 'code-block__fade';
  pre.append(codeEl);
  body.append(pre, fadeOverlay);

  const lines = rawCode.replace(/\r\n/g, '\n').split('\n');
  const hunkRegex = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
  let oldLineNumber = 0;
  let newLineNumber = 0;
  const lineElements = lines.map((line, index) => {
    const lineEl = document.createElement('div');
    lineEl.className = 'code-line';
    const gutter = document.createElement('span');
    gutter.className = 'code-line__gutter';
    const oldNumberEl = document.createElement('span');
    oldNumberEl.className = 'code-line__number code-line__number--old';
    const newNumberEl = document.createElement('span');
    newNumberEl.className = 'code-line__number code-line__number--new';
    gutter.append(oldNumberEl, newNumberEl);
    const contentEl = document.createElement('span');
    contentEl.className = 'code-line__content';
    contentEl.textContent = line || '\u00A0';

    const formatNumber = (val) => {
      return typeof val === 'number' && Number.isFinite(val) && val > 0 ? String(val) : '';
    };

    const setNumbers = (oldVal, newVal) => {
      oldNumberEl.textContent = formatNumber(oldVal);
      newNumberEl.textContent = formatNumber(newVal);
    };

    let displayContent = line || '\u00A0';
    let shouldHide = false;

    if (isDiff) {
      if (line.startsWith('diff ') || line.startsWith('index ') || line.startsWith('---') || line.startsWith('+++')) {
        // 隐藏 diff 头部元信息行
        shouldHide = true;
        lineEl.classList.add('meta');
        setNumbers(undefined, undefined);
      } else if (hunkRegex.test(line)) {
        const match = line.match(hunkRegex);
        if (match) {
          oldLineNumber = parseInt(match[1], 10) || 0;
          newLineNumber = parseInt(match[3], 10) || 0;
        }
        // 隐藏 hunk 头部
        shouldHide = true;
        lineEl.classList.add('meta');
        setNumbers(undefined, undefined);
      } else if (line.startsWith('+')) {
        lineEl.classList.add('added');
        // 移除 + 前缀，只显示实际代码内容
        displayContent = line.slice(1);
        setNumbers(undefined, newLineNumber || undefined);
        if (newLineNumber) {
          newLineNumber += 1;
        }
      } else if (line.startsWith('-')) {
        lineEl.classList.add('removed');
        // 移除 - 前缀，只显示实际代码内容
        displayContent = line.slice(1);
        setNumbers(oldLineNumber || undefined, undefined);
        if (oldLineNumber) {
          oldLineNumber += 1;
        }
      } else if (line.startsWith(' ')) {
        lineEl.classList.add('context');
        // 移除空格前缀
        displayContent = line.slice(1);
        setNumbers(oldLineNumber || undefined, newLineNumber || undefined);
        if (oldLineNumber) {
          oldLineNumber += 1;
        }
        if (newLineNumber) {
          newLineNumber += 1;
        }
      } else {
        lineEl.classList.add('meta');
        setNumbers(undefined, undefined);
      }
    }

    if (shouldHide) {
      lineEl.style.display = 'none';
    }
    contentEl.textContent = displayContent;
    lineEl.append(gutter, contentEl);
    if (index >= CODE_PREVIEW_LINE_COUNT) {
      lineEl.classList.add('is-hidden');
    }
    codeEl.append(lineEl);
    return lineEl;
  });

  const isCollapsible = lines.length > CODE_PREVIEW_LINE_COUNT;
  lineIndicator.textContent = isCollapsible
    ? `${CODE_PREVIEW_LINE_COUNT}/${lines.length} 行`
    : `${lines.length} 行`;

  if (!isCollapsible) {
    toggleBtn.disabled = true;
    toggleBtn.classList.add('code-block__toggle--disabled');
  }

  // 默认折叠状态：显示前10行（collapsed = true 表示折叠状态，只显示前10行）
  let collapsed = true;

  function updateCollapsedState() {
    codeBlock.classList.toggle('is-collapsed', collapsed);
    codeBlock.classList.toggle('is-expanded', !collapsed);
    toggleBtn.setAttribute('aria-label', collapsed ? '展开代码块' : '收起代码块');
    fadeOverlay.classList.toggle('is-hidden', !collapsed || !isCollapsible);
    lineElements.forEach((lineEl, index) => {
      if (!isCollapsible) {
        lineEl.classList.remove('is-hidden');
        return;
      }
      if (index >= CODE_PREVIEW_LINE_COUNT) {
        lineEl.classList.toggle('is-hidden', collapsed);
      }
    });
  }

  function setCollapsedState(nextState) {
    if (!isCollapsible) {
      return;
    }
    const targetState = typeof nextState === 'boolean' ? nextState : !collapsed;
    if (targetState === collapsed) {
      return;
    }
    collapsed = targetState;
    updateCollapsedState();
  }

  toggleBtn.addEventListener('click', () => {
    setCollapsedState(!collapsed);
  });

  updateCollapsedState();

  codeBlock.append(toolbar, body);
  if (isCollapsible) {
    codeBlock.setCollapsed = setCollapsedState;
  }
  return codeBlock;
}

appendBubble('描述你在改的文件或想做的事，我是AutoCoding。', 'ASSISTANT')

