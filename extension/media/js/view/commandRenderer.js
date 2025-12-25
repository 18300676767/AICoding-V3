/**
 * 命令行渲染模块
 * 职责：渲染命令行块，提供 run 和 copy 功能
 */

import { escapeHtml } from '../utils/formatUtils.js';

/**
 * 渲染命令行块
 * @param {string} command - 命令内容
 * @param {number} index - 命令索引
 * @returns {string} HTML 字符串
 */
export function renderCommandBlock(command, index = 0) {
  if (!command || !command.trim()) {
    return '';
  }

  const commandId = `command-${Date.now()}-${index}`;
  const escaped = escapeHtml(command);

  return `
    <div class="command-block-wrapper" data-command-id="${commandId}">
      <div class="command-header">
        <span class="command-label">Command</span>
        <div class="command-actions">
          <button class="action-button action-run command-run-btn" 
                  data-action="run_command" 
                  data-command="${escaped}" 
                  data-command-id="${commandId}"
                  title="Run command">
            Run
          </button>
          <button class="action-button action-copy command-copy-btn" 
                  data-action="copy_content" 
                  data-content="${escaped}" 
                  title="Copy command">
            Copy
          </button>
        </div>
      </div>
      <pre class="command-block"><code>${escaped}</code></pre>
    </div>
  `;
}

/**
 * 从文本中提取命令行块
 * @param {string} text - 文本内容
 * @returns {string[]} 命令列表
 */
export function extractCommands(text) {
  if (!text) {
    return [];
  }

  const commands = [];
  const lines = text.split('\n');
  let inCommandBlock = false;
  let currentCommand = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // 检测命令行块开始（```bash, ```sh, ```shell 等）
    if (trimmed.match(/^```(bash|sh|shell|cmd|powershell)/i)) {
      inCommandBlock = true;
      currentCommand = '';
      continue;
    }

    // 检测代码块结束
    if (trimmed === '```' && inCommandBlock) {
      if (currentCommand.trim()) {
        commands.push(currentCommand.trim());
      }
      inCommandBlock = false;
      currentCommand = '';
      continue;
    }

    // 收集命令内容
    if (inCommandBlock) {
      currentCommand += line + '\n';
    }
  }

  // 处理最后一个命令块
  if (currentCommand.trim()) {
    commands.push(currentCommand.trim());
  }

  return commands;
}

/**
 * 绑定命令行操作事件
 * @param {HTMLElement} container - 容器元素
 * @param {Function} onAction - 操作回调函数
 */
export function bindCommandActions(container, onAction) {
  if (!container) {
    return;
  }

  const runButtons = container.querySelectorAll('.command-run-btn');
  
  runButtons.forEach(button => {
    if (button.dataset.bound === 'true') {
      return;
    }
    button.dataset.bound = 'true';

    button.addEventListener('click', async (e) => {
      e.preventDefault();
      if (button.disabled) {
        return;
      }

      const command = button.dataset.command || '';

      button.disabled = true;
      button.textContent = 'Running...';

      try {
        if (onAction) {
          await onAction({
            action: 'run_command',
            command,
            resourceType: 'command'
          });
        }
      } catch (error) {
        console.error('[CommandRenderer] Run command failed:', error);
        button.disabled = false;
        button.textContent = 'Run';
      }
    });
  });
}

