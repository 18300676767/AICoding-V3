/**
 * 代码块操作模块
 * 职责：处理代码块的 accept、reject、copy、折叠等操作
 */

/**
 * 绑定代码块操作事件
 * @param {HTMLElement} container - 容器元素
 * @param {Function} onAction - 操作回调函数
 */
export function bindCodeBlockActions(container, onAction) {
  if (!container) {
    return;
  }

  // 绑定折叠/展开
  bindToggleButtons(container);
  
  // 绑定 accept 按钮
  bindAcceptButtons(container, onAction);
  
  // 绑定 reject 按钮
  bindRejectButtons(container, onAction);
  
  // 绑定 copy 按钮
  bindCopyButtons(container);
}

/**
 * 绑定折叠/展开按钮
 */
function bindToggleButtons(container) {
  const toggleButtons = container.querySelectorAll('.diff-toggle-btn');
  
  toggleButtons.forEach(button => {
    if (button.dataset.bound === 'true') {
      return;
    }
    button.dataset.bound = 'true';

    button.addEventListener('click', (e) => {
      e.preventDefault();
      const blockId = button.dataset.blockId;
      if (!blockId) {
        return;
      }

      const wrapper = container.querySelector(`[data-block-id="${blockId}"]`);
      if (!wrapper) {
        return;
      }

      const contentWrapper = wrapper.querySelector('.diff-content-wrapper');
      const icon = button.querySelector('.diff-toggle-icon');
      
      if (!contentWrapper || !icon) {
        return;
      }

      const isExpanded = icon.dataset.expanded === 'true';
      
      if (isExpanded) {
        // 折叠
        contentWrapper.style.display = 'none';
        icon.dataset.expanded = 'false';
        icon.src = icon.src.replace('2.png', '1.png');
        icon.alt = 'Expand';
      } else {
        // 展开
        contentWrapper.style.display = 'block';
        icon.dataset.expanded = 'true';
        icon.src = icon.src.replace('1.png', '2.png');
        icon.alt = 'Collapse';
      }
    });
  });
}

/**
 * 绑定 Accept 按钮
 */
function bindAcceptButtons(container, onAction) {
  const acceptButtons = container.querySelectorAll('.action-accept');
  
  acceptButtons.forEach(button => {
    if (button.dataset.bound === 'true') {
      return;
    }
    button.dataset.bound = 'true';

    button.addEventListener('click', async (e) => {
      e.preventDefault();
      if (button.disabled) {
        return;
      }

      const path = button.dataset.path || '';
      const content = button.dataset.content || '';

      button.disabled = true;
      button.textContent = 'Processing...';

      try {
        if (onAction) {
          await onAction({
            action: 'accept_diff',
            path,
            content,
            resourceType: 'file'
          });
        }
      } catch (error) {
        console.error('[CodeBlockActions] Accept failed:', error);
        button.disabled = false;
        button.textContent = 'Accept';
      }
    });
  });
}

/**
 * 绑定 Reject 按钮
 */
function bindRejectButtons(container, onAction) {
  const rejectButtons = container.querySelectorAll('.action-reject');
  
  rejectButtons.forEach(button => {
    if (button.dataset.bound === 'true') {
      return;
    }
    button.dataset.bound = 'true';

    button.addEventListener('click', async (e) => {
      e.preventDefault();
      if (button.disabled) {
        return;
      }

      const path = button.dataset.path || '';

      button.disabled = true;
      button.textContent = 'Processing...';

      try {
        if (onAction) {
          await onAction({
            action: 'reject_block',
            path,
            resourceType: 'file'
          });
        }
      } catch (error) {
        console.error('[CodeBlockActions] Reject failed:', error);
        button.disabled = false;
        button.textContent = 'Reject';
      }
    });
  });
}

/**
 * 绑定 Copy 按钮
 */
function bindCopyButtons(container) {
  const copyButtons = container.querySelectorAll('.action-copy');
  
  copyButtons.forEach(button => {
    if (button.dataset.bound === 'true') {
      return;
    }
    button.dataset.bound = 'true';

    button.addEventListener('click', async (e) => {
      e.preventDefault();
      if (button.disabled) {
        return;
      }

      const content = button.dataset.content || '';
      if (!content) {
        return;
      }

      try {
        await navigator.clipboard.writeText(content);
        const originalText = button.textContent || 'Copy';
        button.textContent = 'Copied!';
        button.style.opacity = '0.7';
        
        setTimeout(() => {
          button.textContent = originalText;
          button.style.opacity = '1';
        }, 2000);
      } catch (error) {
        console.error('[CodeBlockActions] Copy failed:', error);
        // 降级方案
        const textarea = document.createElement('textarea');
        textarea.value = content;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        try {
          document.execCommand('copy');
          button.textContent = 'Copied!';
          setTimeout(() => {
            button.textContent = 'Copy';
          }, 2000);
        } catch (e) {
          console.error('[CodeBlockActions] Fallback copy failed:', e);
        }
        document.body.removeChild(textarea);
      }
    });
  });
}

