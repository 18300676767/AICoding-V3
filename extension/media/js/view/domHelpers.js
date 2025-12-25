/**
 * DOM 辅助函数
 * 统一管理 DOM 元素查询，避免在 Controller 层直接操作 DOM
 */

/**
 * 获取聊天消息容器
 */
export function getChatMessagesContainer() {
  return document.getElementById('chatMessages');
}

/**
 * 获取聊天输入框元素
 */
export function getChatInputElement() {
  return document.getElementById('chatInput');
}

/**
 * 获取发送按钮元素
 */
export function getSendButtonElement() {
  return document.getElementById('sendButton');
}

/**
 * 检查必要的 DOM 元素是否存在
 * @returns {Object} 包含所有必要元素的对象，如果不存在则返回 null
 */
export function getChatElements() {
  const sendButton = getSendButtonElement();
  const chatInput = getChatInputElement();
  const messagesContainer = getChatMessagesContainer();

  if (!sendButton || !chatInput || !messagesContainer) {
    return null;
  }

  return {
    sendButton,
    chatInput,
    messagesContainer
  };
}

