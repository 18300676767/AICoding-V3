/**
 * Diff 处理工具函数（TypeScript 版本）
 */

/**
 * 从 diff 文本中提取实际文件内容（去掉 diff 标记）
 * @param diffText - diff 文本
 * @returns 实际文件内容
 */
export function extractFileContentFromDiff(diffText: string): string {
  if (!diffText) {
    return '';
  }
  
  // 保留原始换行符（使用 split 但保留换行信息）
  const lines = diffText.split(/\r?\n/);
  const contentLines: string[] = [];
  let inHunk = false;
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLastLine = i === lines.length - 1;
    
    // 跳过 diff 头部元信息
    if (line.startsWith('diff --git') || 
        line.startsWith('index ') || 
        line.startsWith('--- ') || 
        line.startsWith('+++ ')) {
      continue;
    }
    
    // 检测 hunk 头部（@@ ... @@）
    if (line.startsWith('@@')) {
      inHunk = true;
      continue;
    }
    
    if (inHunk) {
      // 只保留新增的行（+）和未修改的行（空格开头）
      if (line.startsWith('+') && !line.startsWith('+++')) {
        contentLines.push(line.slice(1)); // 去掉 + 前缀
      } else if (line.startsWith(' ') || line === '') {
        // 保留上下文行（空格开头）和空行
        contentLines.push(line.slice(1)); // 去掉空格前缀
      }
      // 跳过删除的行（-）
    } else if (!line.startsWith('-') && !line.startsWith('+') && line.trim() !== '') {
      // 如果没有 hunk 标记，可能是简单格式，保留非 diff 标记行
      contentLines.push(line);
    }
  }
  
  // 使用 \n 连接，确保换行符一致
  return contentLines.join('\n');
}

