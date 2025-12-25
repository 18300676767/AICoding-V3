// Diff 卡片视图
import { ICON_SVGS } from '../utils/constants.js';
import { extractFilePathFromDiff, detectLanguageFromPath, detectFileStatus, calculateDiffStats, buildFallbackDiff, extractFileContentFromDiff } from '../utils/diffUtils.js';
import { createCodeBlock } from './codeBlockView.js';
import { getVscodeApi } from '../utils/vscodeApi.js';

const vscode = getVscodeApi();

/**
 * 创建文件操作按钮
 */
export function createFileActionButton(iconKey, type, tooltip) {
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
export function updateFileActionState(section, actionState) {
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
}

/**
 * 从代码块创建 Diff 卡片（用于流式输出中的不完整 diff）
 */
export function createDiffCardFromCodeBlock(diffText = '') {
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
  
  const titlePath = document.createElement('button');
  titlePath.type = 'button';
  titlePath.className = 'workspace-change-file__path';
  titlePath.textContent = filePath;
  // 点击文件名打开文件（修改文件打开源文件，新增文件打开预览）
  titlePath.addEventListener('click', (event) => {
    event.stopPropagation();
    vscode?.postMessage({
      type: 'OPEN_FILE_IN_EDITOR',
      filePath: filePath,
      isNewFile: status === 'added' // 新增文件需要预览模式
    });
  });
  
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

  const copyBtn = createFileActionButton('copy', 'copy', '复制文件内容');
  copyBtn.addEventListener('click', async () => {
    // 提取实际文件内容（去掉 diff 标记）
    const fileContent = extractFileContentFromDiff(diffText);
    try {
      await navigator.clipboard.writeText(fileContent);
      // 提供视觉反馈
      const originalText = copyBtn.textContent;
      copyBtn.textContent = '已复制';
      setTimeout(() => {
        copyBtn.textContent = originalText;
      }, 2000);
    } catch (error) {
      console.error('[DiffCard] Copy failed:', error);
      // 降级方案
      const textarea = document.createElement('textarea');
      textarea.value = fileContent;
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
        console.error('[DiffCard] Fallback copy failed:', e);
      }
      document.body.removeChild(textarea);
    }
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

/**
 * 创建工作区变更文件卡片（完整版本，带接受/拒绝按钮）
 */
export function createWorkspaceChangeFile(historyItem, file) {
  const section = document.createElement('section');
  section.className = 'workspace-change-file';
  
  // 存储文件路径作为数据属性，用于后续更新状态
  section.setAttribute('data-file-path', file.filePath);
  section.setAttribute('data-chat-section-id', historyItem.chatSectionId || '');
  
  // 检查文件是否已经被接受或拒绝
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
  
  // 检测文件状态
  const fileStatus = detectFileStatus(diffText, file);
  const isNewFile = fileStatus === 'added';
  
  titlePath.addEventListener('click', (event) => {
    event.stopPropagation();
    // 只有在未保存（未接受/未拒绝）时才能打开文件
    if (!file.accepted && !file.rejected) {
      vscode?.postMessage({
        type: 'OPEN_FILE_IN_EDITOR',
        filePath: file.filePath,
        isNewFile: isNewFile, // 新增文件需要预览模式
        diffText: diffText // 传递diff内容，用于显示差异（新增和修改都需要）
      });
    }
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

  // 检测是否有多个修改点（多个 hunk）
  const hunkCount = (diffText.match(/^@@/gm) || []).length;
  const hasMultipleChanges = hunkCount > 1;

  const acceptBtn = createFileActionButton('accept', 'accept', '接受更改');
  if (file.accepted || file.rejected) {
    acceptBtn.disabled = true;
    acceptBtn.classList.add('workspace-change-file__action--disabled');
  }
  // 注意：acceptBtn 的事件监听器将在 codeBlock 创建后注册

  const rejectBtn = createFileActionButton('reject', 'reject', '拒绝更改');
  if (file.accepted || file.rejected) {
    rejectBtn.disabled = true;
    rejectBtn.classList.add('workspace-change-file__action--disabled');
  } else {
    rejectBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      updateFileActionState(section, 'rejected');
      vscode?.postMessage({
        type: 'REJECT_WORKSPACE_CHANGE',
        chatSectionId: historyItem.chatSectionId,
        files: [file]
      });
    });
  }

  // 如果有多个修改点，添加 KeepAll/UndoAll 按钮（事件监听器将在 codeBlock 创建后注册）
  let keepAllBtn = null;
  let undoAllBtn = null;
  if (hasMultipleChanges && !file.accepted && !file.rejected) {
    keepAllBtn = createFileActionButton('accept', 'keepAll', '保留所有变更');
    undoAllBtn = createFileActionButton('reject', 'undoAll', '撤销所有变更');
    actions.append(keepAllBtn, undoAllBtn);
  }

  const copyBtn = createFileActionButton('copy', 'copy', '复制文件内容');
  copyBtn.addEventListener('click', async () => {
    // 提取实际文件内容（去掉 diff 标记）
    const fileContent = extractFileContentFromDiff(diffText);
    try {
      await navigator.clipboard.writeText(fileContent);
      // 提供视觉反馈
      const originalText = copyBtn.textContent;
      copyBtn.textContent = '已复制';
      setTimeout(() => {
        copyBtn.textContent = originalText;
      }, 2000);
    } catch (error) {
      console.error('[DiffCard] Copy failed:', error);
      // 降级方案
      const textarea = document.createElement('textarea');
      textarea.value = fileContent;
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
        console.error('[DiffCard] Fallback copy failed:', e);
      }
      document.body.removeChild(textarea);
    }
  });

  actions.append(acceptBtn, rejectBtn, copyBtn);

  header.append(headerLeft, actions);

  const body = document.createElement('div');
  body.className = 'workspace-change-file__body';
  const codeBlock = createCodeBlock('diff', diffText);
  body.append(codeBlock);
  
  // 现在 codeBlock 已创建，可以注册所有依赖它的事件监听器
  
  // 注册 acceptBtn 的事件监听器（如果按钮未禁用）
  if (!file.accepted && !file.rejected) {
    acceptBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      updateFileActionState(section, 'accepted');
      // 获取所有行的 keep/undo 状态，构建部分应用的 diff
      const modifiedDiff = buildModifiedDiff(diffText, codeBlock);
      const modifiedFile = { ...file, diffText: modifiedDiff };
      vscode?.postMessage({
        type: 'APPLY_WORKSPACE_CHANGE',
        chatSectionId: historyItem.chatSectionId,
        files: [modifiedFile]
      });
    });
  }
  
  // 注册 keepAllBtn 和 undoAllBtn 的事件监听器（如果有多个修改点）
  if (hasMultipleChanges && !file.accepted && !file.rejected && keepAllBtn && undoAllBtn) {
    keepAllBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      // 标记所有 added 行为 keep，所有 removed 行为 undo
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
    });

    undoAllBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      // 标记所有 added 行为 undo，所有 removed 行为 keep（恢复原状）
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
    });
  }
  
  // 监听代码块的行操作事件，更新 diff 统计
  if (codeBlock) {
    codeBlock.addEventListener('lineAction', () => {
      // 重新计算统计信息
      const modifiedDiff = buildModifiedDiff(diffText, codeBlock);
      const newStats = calculateDiffStats(modifiedDiff);
      stats.innerHTML = `
        <span class="stats-added">+${newStats.added}</span>
        <span class="stats-removed">-${newStats.removed}</span>
      `;
    });
  }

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

