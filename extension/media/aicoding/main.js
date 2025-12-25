// AICoding 聊天界面主入口
import { createHistoryRenderer } from './services/historyService.js';
import { createEventHandler } from './controllers/eventHandler.js';
import { getVscodeApi } from './utils/vscodeApi.js';

const vscode = getVscodeApi();
const root = document.getElementById('chat-root');

// 创建 DOM 元素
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

// 初始化服务
const historyRenderer = createHistoryRenderer(historyEl);
const eventHandler = createEventHandler(historyRenderer);

// 发送消息的函数
function sendMessage() {
  const value = textarea.value.trim();
  if (!value) return;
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
});

// 监听窗口消息
window.addEventListener('message', eventHandler.handleMessage);

// 显示欢迎消息
const welcomeBubble = document.createElement('div');
welcomeBubble.className = 'chat-bubble assistant';
welcomeBubble.textContent = '描述你在改的文件或想做的事，我是AutoCoding。';
historyEl.append(welcomeBubble);

