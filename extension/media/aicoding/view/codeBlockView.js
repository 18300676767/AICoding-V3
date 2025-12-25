// 代码块视图
import { CODE_PREVIEW_LINE_COUNT, ICON_SVGS, isExecutableLanguage } from '../utils/constants.js';
import { getVscodeApi } from '../utils/vscodeApi.js';

const vscode = getVscodeApi();

/**
 * 创建代码块元素
 */
function isCommandLike(rawCode = '') {
  const trimmed = (rawCode || '').trim();
  if (!trimmed) return false;
  // 单行命令、且字符数可控
  if (trimmed.includes('\n')) return false;
  if (trimmed.length > 200) return false;
  // 常见命令前缀
  return /^(python|node|npm|pnpm|yarn|pip|pip3|bash|sh|powershell|pwsh|cmd|\.\/|\.\\)/i.test(trimmed);
}

export function createCodeBlock(rawLang = '', rawCode = '') {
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

  // 判断是否为可执行脚本语言或命令行文本
  const isExecutable = isExecutableLanguage(language) || isCommandLike(rawCode);

  // 所有代码块都添加 Copy 按钮
  const copyBtn = document.createElement('button');
  copyBtn.className = 'code-block__button code-block__action';
  copyBtn.type = 'button';
  copyBtn.setAttribute('data-action', 'copy');
  copyBtn.setAttribute('title', '复制代码');
  const copyIcon = document.createElement('span');
  copyIcon.className = 'code-block__action-icon';
  copyIcon.innerHTML = ICON_SVGS.copy;
  copyIcon.style.display = 'inline-flex';
  copyIcon.style.alignItems = 'center';
  copyIcon.style.width = '14px';
  copyIcon.style.height = '14px';
  copyBtn.append(copyIcon);
  copyBtn.append(document.createTextNode('复制'));
  
  // 复制功能
  copyBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(rawCode);
      const originalText = copyBtn.textContent;
      copyBtn.textContent = '已复制';
      copyBtn.style.opacity = '0.7';
      setTimeout(() => {
        copyBtn.textContent = originalText;
        copyBtn.style.opacity = '1';
      }, 2000);
    } catch (error) {
      console.error('[CodeBlock] Copy failed:', error);
      // 降级方案
      const textarea = document.createElement('textarea');
      textarea.value = rawCode;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        copyBtn.textContent = '已复制';
        setTimeout(() => {
          copyBtn.textContent = '复制';
        }, 2000);
      } catch (e) {
        console.error('[CodeBlock] Fallback copy failed:', e);
      }
      document.body.removeChild(textarea);
    }
  });
  
  actions.append(copyBtn);

  // 如果是可执行脚本，额外添加 Run 按钮
  if (isExecutable) {
    // Run 按钮
    const runBtn = document.createElement('button');
    runBtn.className = 'code-block__button code-block__action code-block__action--run';
    runBtn.type = 'button';
    runBtn.setAttribute('data-action', 'run');
    runBtn.setAttribute('title', '运行命令');
    const runIcon = document.createElement('span');
    runIcon.className = 'code-block__action-icon';
    runIcon.innerHTML = ICON_SVGS.run || '▶';
    runIcon.style.display = 'inline-flex';
    runIcon.style.alignItems = 'center';
    runIcon.style.width = '14px';
    runIcon.style.height = '14px';
    runBtn.append(runIcon);
    runBtn.append(document.createTextNode('运行'));
    
    // 运行功能
    runBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (runBtn.disabled) {
        return;
      }
      
      const originalText = runBtn.textContent;
      runBtn.disabled = true;
      runBtn.textContent = '运行中...';
      runBtn.style.opacity = '0.7';
      
      try {
        // 发送消息到 VS Code 扩展
        vscode?.postMessage({
          type: 'EXECUTE_ACTION',
          action: 'run_command',
          command: rawCode,
          content: rawCode
        });
        
        // 3秒后恢复按钮状态（实际执行结果通过消息回调处理）
        setTimeout(() => {
          runBtn.disabled = false;
          runBtn.textContent = originalText;
          runBtn.style.opacity = '1';
        }, 3000);
      } catch (error) {
        console.error('[CodeBlock] Run command failed:', error);
        runBtn.disabled = false;
        runBtn.textContent = originalText;
        runBtn.style.opacity = '1';
      }
    });
    
    actions.append(runBtn);
  }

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
        // 存储行号信息用于 keep/undo
        lineEl.setAttribute('data-new-line', newLineNumber || '');
        lineEl.setAttribute('data-line-type', 'added');
        if (newLineNumber) {
          newLineNumber += 1;
        }
      } else if (line.startsWith('-')) {
        lineEl.classList.add('removed');
        // 移除 - 前缀，只显示实际代码内容
        displayContent = line.slice(1);
        setNumbers(oldLineNumber || undefined, undefined);
        // 存储行号信息用于 keep/undo
        lineEl.setAttribute('data-old-line', oldLineNumber || '');
        lineEl.setAttribute('data-line-type', 'removed');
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

