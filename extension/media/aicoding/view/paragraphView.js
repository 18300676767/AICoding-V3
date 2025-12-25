// 段落视图
import { escapeHtml } from '../utils/formatUtils.js';

/**
 * 创建段落元素
 */
export function createParagraph(text) {
  const paragraph = document.createElement('p');
  paragraph.innerHTML = escapeHtml(text).replace(/\n/g, '<br>');
  return paragraph;
}

