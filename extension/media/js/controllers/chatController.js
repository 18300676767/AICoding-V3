import { chatState } from '../state/chatState.js';
import {
  addChatMessage,
  beginChatStream,
  updateChatStream,
  endChatStream,
  setChatControlsDisabled,
  clearChatInput,
  getChatInputValue,
  markActionStarted,
  markActionCompleted,
  registerChatEventListeners
} from '../view/chatView.js';

export function createChatController(vscodeService) {
  let extensionUri = '';
  let imgBaseUri = '';

  function init() {
    console.log('[ChatController] Initializing...');
    
    // 从 vscode API 获取 extensionUri（如果可用）
    if (typeof vscode !== 'undefined' && vscode.getExtensionUri) {
      extensionUri = vscode.getExtensionUri();
    } else {
      // 尝试从 URL 获取
      const urlParams = new URLSearchParams(window.location.search);
      extensionUri = urlParams.get('extensionUri') || '';
    }
    
    // 通过 View 层注册事件监听器（遵守分层原则）
    registerChatEventListeners({
      onSendMessage: handleSendMessage
    });
    
    console.log('[ChatController] Initialized, extensionUri:', extensionUri);
  }

  function handleSendMessage() {
    console.log('[ChatController] handleSendMessage called');
    if (chatState.isStreaming) {
      console.warn('[Webview] Stream in progress, cannot send new message');
      return;
    }

    const message = getChatInputValue().trim();
    console.log('[ChatController] Message:', message);
    if (!message) {
      console.log('[ChatController] Empty message, returning');
      return;
    }

    addChatMessage('user', message, null, extensionUri, imgBaseUri);
    clearChatInput();
    chatState.isStreaming = true;
    setChatControlsDisabled(true);

    vscodeService.postMessage({
      command: 'sendChatMessage',
      message
    });
  }

  function handleActionRequest({ action, path, content, resourceType }) {
    if (!action) {
      console.warn('[Webview] Unknown action type');
      return;
    }

    vscodeService.postMessage({
      command: 'executeAction',
      action,
      path,
      content,
      resourceType
    });
  }

  function handleMessage(message) {
    // 调试：打印所有从扩展收到的消息，便于确认是否有重复/截断
    console.log('[ChatController] Received message:', {
      command: message.command,
      textPreview: typeof message.text === 'string' ? message.text.slice(0, 200) : undefined,
      fullTextPreview: typeof message.fullText === 'string' ? message.fullText.slice(0, 200) : undefined,
      hasFullText: !!message.fullText,
      hasText: !!message.text
    });

    switch (message.command) {
      case 'chatResponse':
        addChatMessage('assistant', message.text, handleActionRequest, extensionUri, imgBaseUri);
        chatState.isStreaming = false;
        setChatControlsDisabled(false);
        return true;

      case 'chatStreamStart':
        // 从消息中获取 extensionUri 和 imgBaseUri（如果提供）
        if (message.extensionUri) {
          extensionUri = message.extensionUri;
        }
        if (message.imgBaseUri) {
          imgBaseUri = message.imgBaseUri;
        }
        beginChatStream(handleActionRequest, extensionUri, imgBaseUri);
        return true;

      case 'chatStreamChunk':
        // 从消息中获取 extensionUri 和 imgBaseUri（如果提供）
        if (message.extensionUri) {
          extensionUri = message.extensionUri;
        }
        if (message.imgBaseUri) {
          imgBaseUri = message.imgBaseUri;
        }
        updateChatStream(message.fullText, handleActionRequest, extensionUri, imgBaseUri);
        return true;

      case 'chatStreamEnd':
        // 从消息中获取 extensionUri 和 imgBaseUri（如果提供）
        if (message.extensionUri) {
          extensionUri = message.extensionUri;
        }
        if (message.imgBaseUri) {
          imgBaseUri = message.imgBaseUri;
        }
        endChatStream(message.text, handleActionRequest, extensionUri, imgBaseUri);
        chatState.isStreaming = false;
        setChatControlsDisabled(false);
        return true;

      case 'chatStreamError':
        // 如果流式已经开始，先结束流式状态，然后显示错误消息
        if (chatState.currentStreamMessage) {
          endChatStream(message.text, handleActionRequest, extensionUri, imgBaseUri);
        } else {
          // 如果流式还没开始，直接显示错误消息
          addChatMessage('assistant', message.text, handleActionRequest, extensionUri, imgBaseUri);
        }
        chatState.isStreaming = false;
        setChatControlsDisabled(false);
        return true;

      case 'chatEnableControls':
        chatState.isStreaming = false;
        setChatControlsDisabled(false);
        return true;

      case 'actionStarted':
        markActionStarted(message.path);
        return true;

      case 'actionCompleted':
        markActionCompleted(message.path, {
          success: message.success,
          message: message.message
        });
        return true;

      default:
        return false;
    }
  }

  return {
    init,
    handleMessage,
    handleSendMessage
  };
}

