/**
 * Diff 解析工具模块
 * 职责：解析 diff 格式的代码块，提取元信息和代码行
 */

/**
 * 解析 diff 代码块
 * @param {string} code - diff 代码内容
 * @returns {Object} 解析结果
 */
export function parseDiffBlock(code) {
  if (!code) {
    return { isValid: false };
  }

  const lines = code.split('\n');
  let addedLines = 0;
  let removedLines = 0;
  let hasDiffContent = false;

  // 统计增删行数
  for (const line of lines) {
    if (line.startsWith('+') && !line.startsWith('+++')) {
      addedLines++;
      hasDiffContent = true;
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      removedLines++;
      hasDiffContent = true;
    }
  }

  return {
    isValid: hasDiffContent,
    addedLines,
    removedLines,
    totalLines: lines.length,
    content: code
  };
}

/**
 * 检查是否为 diff 格式
 * @param {string} code - 代码内容
 * @returns {boolean}
 */
export function isDiffFormat(code) {
  if (!code) {
    return false;
  }
  
  // 检查是否包含 diff 标记
  const diffMarkers = [
    /^diff --git/,
    /^--- /,
    /^\+\+\+ /,
    /^@@ -?\d+,\d+ \+\d+,\d+ @@/
  ];

  const lines = code.split('\n');
  let markerCount = 0;

  for (const line of lines) {
    for (const marker of diffMarkers) {
      if (marker.test(line)) {
        markerCount++;
        break;
      }
    }
    // 如果找到多个标记，很可能是 diff 格式
    if (markerCount >= 2) {
      return true;
    }
  }

  return false;
}

