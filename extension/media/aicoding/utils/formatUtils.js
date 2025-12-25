// 格式化工具函数

/**
 * 格式化时间戳
 */
export function formatTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString();
  } catch {
    return '';
  }
}

/**
 * HTML 转义
 */
export function escapeHtml(str) {
  return (str || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

/**
 * 生成 markdown 内容的简单哈希（用于检测内容是否变化）
 */
export function getMarkdownHash(markdown) {
  // 使用内容长度和前200个字符作为哈希，更精确
  if (!markdown) return '0';
  // 也包含最后100个字符，确保能检测到末尾的变化
  const start = markdown.substring(0, 200).replace(/\s/g, '');
  const end = markdown.length > 200 ? markdown.substring(markdown.length - 100).replace(/\s/g, '') : '';
  return `${markdown.length}-${start}-${end}`;
}

/**
 * 计算历史记录的哈希（用于快速检测是否有变化）
 */
export function getHistoryHash(history) {
  if (!history || history.length === 0) return 'empty';
  return history.map(item => {
    const text = item?.markdownText || '';
    const files = item?.workspaceChange?.files?.length || 0;
    return `${text.length}-${files}`;
  }).join('|');
}

