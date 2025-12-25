// Diff 处理工具函数

/**
 * 从 diff 文本中提取文件路径
 */
export function extractFilePathFromDiff(diffText = '') {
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

/**
 * 从文件路径检测语言
 */
export function detectLanguageFromPath(filePath = '') {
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

/**
 * 检测文件状态（新增/删除/修改）
 */
export function detectFileStatus(diffText = '', file = {}) {
  if (file.isNewFile || diffText.includes('--- /dev/null')) {
    return 'added';
  }
  if (diffText.includes('+++ /dev/null')) {
    return 'deleted';
  }
  return 'modified';
}

/**
 * 计算 diff 统计信息
 */
export function calculateDiffStats(diffText = '') {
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

/**
 * 构建回退 diff（当没有 diff 文本时）
 */
export function buildFallbackDiff(file) {
  const normalizedPath = file.filePath || 'workspace/file';
  const headerLines = [
    `diff --git a/${normalizedPath} b/${normalizedPath}`,
    file.isNewFile ? '--- /dev/null' : `--- a/${normalizedPath}`,
    `+++ b/${normalizedPath}`
  ];
  const newContent = (file.newText || '').split('\n').map((line) => `+${line}`);
  return [...headerLines, ...newContent].join('\n');
}

/**
 * 从 diff 文本中提取实际文件内容（去掉 diff 标记）
 * @param {string} diffText - diff 文本
 * @returns {string} 实际文件内容
 */
export function extractFileContentFromDiff(diffText = '') {
  if (!diffText) {
    return '';
  }
  
  const lines = diffText.split('\n');
  const contentLines = [];
  let inHunk = false;
  
  for (const line of lines) {
    // 跳过 diff 头部元信息
    if (line.startsWith('diff --git') || 
        line.startsWith('index ') ||
        line.startsWith('--- ') ||
        line.startsWith('+++ ')) {
      continue;
    }
    
    // 检测 hunk 头部
    if (line.startsWith('@@')) {
      inHunk = true;
      continue;
    }
    
    // 在 hunk 内部，提取实际内容
    if (inHunk) {
      if (line.startsWith('+')) {
        // 新增行：去掉 + 前缀
        contentLines.push(line.slice(1));
      } else if (line.startsWith(' ')) {
        // 上下文行：去掉空格前缀
        contentLines.push(line.slice(1));
      } else if (line.startsWith('-')) {
        // 删除行：跳过（不包含在最终文件中）
        continue;
      } else if (line.trim() === '') {
        // 空行：保留
        contentLines.push('');
      }
    }
  }
  
  return contentLines.join('\n');
}

/**
 * 验证内容是否为真正的 diff 格式
 */
export function isValidDiffContent(content) {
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
}

