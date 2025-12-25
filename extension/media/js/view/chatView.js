import { chatState } from '../state/chatState.js';
import { escapeHtml, processMessageContent } from '../utils/messageFormatter.js';
import {
  getChatMessagesContainer,
  getChatInputElement,
  getSendButtonElement
} from './domHelpers.js';
import { bindCodeBlockActions } from './codeBlockActions.js';
import { bindCommandActions } from './commandRenderer.js';

function scrollMessagesToBottom() {
  const container = getChatMessagesContainer();
  if (container) {
    container.scrollTop = container.scrollHeight;
  }
}

function bindActionButtons(container, onAction, extensionUri = '') {
  if (!container) {
    return;
  }

  // 绑定代码块操作（accept、reject、copy、折叠）
  bindCodeBlockActions(container, onAction);
  
  // 绑定命令行操作（run、copy）
  bindCommandActions(container, onAction);

  const buttons = container.querySelectorAll('.action-button');
  buttons.forEach((button) => {
    const actionButton = button;
    if (!(actionButton instanceof HTMLButtonElement)) {
      return;
    }
    if (actionButton.dataset.bound === 'true') {
      return;
    }
    actionButton.dataset.bound = 'true';

    actionButton.addEventListener('click', async (event) => {
      event.preventDefault();
      if (actionButton.disabled) {
        return;
      }

      const action = actionButton.dataset.action || '';
      const path = actionButton.dataset.path || '';
      const content = actionButton.dataset.content || '';
      const resourceType = actionButton.dataset.resourceType || 'file';

      // 处理 Copy 操作（直接在客户端完成）
      if (action === 'copy_content') {
        try {
          await navigator.clipboard.writeText(content);
          const originalText = actionButton.textContent || 'Copy';
          actionButton.textContent = 'Copied!';
          actionButton.style.opacity = '0.7';
          setTimeout(() => {
            actionButton.textContent = originalText;
            actionButton.style.opacity = '1';
          }, 2000);
        } catch (error) {
          console.error('[Webview] Copy failed:', error);
          // 降级方案：使用 textarea
          const textarea = document.createElement('textarea');
          textarea.value = content;
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          try {
            document.execCommand('copy');
            const originalText = actionButton.textContent || 'Copy';
            actionButton.textContent = 'Copied!';
            setTimeout(() => {
              actionButton.textContent = originalText;
            }, 2000);
          } catch (e) {
            console.error('[Webview] Fallback copy failed:', e);
          }
          document.body.removeChild(textarea);
        }
        return;
      }

      // 其他操作需要 onAction 处理
      if (!onAction) {
        return;
      }

      actionButton.dataset.originalText = actionButton.textContent || '';
      actionButton.disabled = true;
      actionButton.textContent = 'Processing...';

      try {
        onAction({ action, path, content, resourceType });
      } catch (error) {
        console.error('[Webview] Action handler failed:', error);
        actionButton.disabled = false;
        actionButton.textContent = actionButton.dataset.originalText || 'Retry';
      }
    });
  });
}

function renderMessageElement(role, content, onAction, extensionUri = '', imgBaseUri = '') {
  const container = getChatMessagesContainer();
  if (!container) {
    return null;
  }

  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${role}`;

  const messageContent = document.createElement('div');
  messageContent.className = 'message-content';
  messageContent.innerHTML = processMessageContent(content, extensionUri, imgBaseUri);
  messageDiv.appendChild(messageContent);

  container.appendChild(messageDiv);
  bindActionButtons(messageContent, onAction, extensionUri);
  scrollMessagesToBottom();
  return messageDiv;
}

export function addChatMessage(role, content, onAction, extensionUri = '', imgBaseUri = '') {
  return renderMessageElement(role, content, onAction, extensionUri, imgBaseUri);
}

export function beginChatStream(onAction, extensionUri = '', imgBaseUri = '') {
  chatState.isStreaming = true;
  setChatControlsDisabled(true);
  chatState.currentStreamMessage = renderMessageElement('assistant', '', onAction, extensionUri, imgBaseUri);
}

export function updateChatStream(fullText, onAction, extensionUri = '', imgBaseUri = '') {
  if (!chatState.currentStreamMessage) {
    return;
  }

  const contentDiv = chatState.currentStreamMessage.querySelector('.message-content');
  if (contentDiv) {
    contentDiv.innerHTML = processMessageContent(fullText, extensionUri, imgBaseUri);
    bindActionButtons(contentDiv, onAction, extensionUri);
    scrollMessagesToBottom();
  }
}

export function endChatStream(finalText, onAction, extensionUri = '', imgBaseUri = '') {
  if (chatState.currentStreamMessage) {
    const contentDiv = chatState.currentStreamMessage.querySelector('.message-content');
    if (contentDiv) {
      contentDiv.innerHTML = processMessageContent(finalText, extensionUri, imgBaseUri);
      bindActionButtons(contentDiv, onAction, extensionUri);
    }
  }
  chatState.currentStreamMessage = null;
  chatState.isStreaming = false;
  setChatControlsDisabled(false);
  scrollMessagesToBottom();
}

export function setChatControlsDisabled(disabled) {
  const sendButton = getSendButtonElement();
  const chatInput = getChatInputElement();
  if (sendButton) {
    sendButton.disabled = disabled;
  }
  if (chatInput) {
    chatInput.disabled = disabled;
  }
}

export function getChatInputValue() {
  const chatInput = getChatInputElement();
  return chatInput ? chatInput.value : '';
}

export function clearChatInput() {
  const chatInput = getChatInputElement();
  if (chatInput) {
    chatInput.value = '';
  }
}

function getActionButtonsByPath(path) {
  if (!path) {
    return [];
  }
  const escapedPath = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(path) : path.replace(/"/g, '\\"');
  const selector = `.action-button[data-path="${escapedPath}"]`;
  return Array.from(document.querySelectorAll(selector)).filter((el) => el instanceof HTMLButtonElement);
}

export function markActionStarted(path) {
  const buttons = getActionButtonsByPath(path);
  buttons.forEach((button) => {
    button.disabled = true;
    button.textContent = '处理中...';
  });
}

export function markActionCompleted(path, { success, message }) {
  const buttons = getActionButtonsByPath(path);
  buttons.forEach((button) => {
    if (success) {
      button.textContent = '✅ 已完成';
      button.style.opacity = '0.7';
    } else {
      button.textContent = '❌ 失败';
      button.disabled = false;
    }
  });

  if (message) {
    showActionNotification(success, message);
  }
}

export function showActionNotification(success, message) {
  const container = getChatMessagesContainer();
  if (!container || !message) {
    return;
  }

  const notification = document.createElement('div');
  notification.className = 'message assistant';
  notification.style.marginTop = '10px';
  notification.style.padding = '8px';
  notification.style.backgroundColor = success
    ? 'var(--vscode-inputValidation-infoBackground)'
    : 'var(--vscode-inputValidation-errorBackground)';

  notification.innerHTML = `<div class="message-content">${success ? '✅' : '❌'} ${escapeHtml(message)}</div>`;
  container.appendChild(notification);
  scrollMessagesToBottom();
}

/**
 * 注册聊天相关的事件监听器
 * 将 DOM 操作集中在 View 层，Controller 层通过此函数注册回调
 * @param {Object} handlers - 事件处理器对象
 * @param {Function} handlers.onSendMessage - 发送消息的回调函数
 */
export function registerChatEventListeners({ onSendMessage }) {
  const sendButton = getSendButtonElement();
  const chatInput = getChatInputElement();

  console.log('[ChatView] Registering events, sendButton:', sendButton, 'chatInput:', chatInput);

  if (sendButton) {
    sendButton.addEventListener('click', (event) => {
      event.preventDefault();
      console.log('[ChatView] Send button clicked');
      onSendMessage?.();
    });
    console.log('[ChatView] Send button event listener added');
  } else {
    console.warn('[ChatView] Send button not found!');
  }

  if (chatInput) {
    chatInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        onSendMessage?.();
      }
    });
  }
}

