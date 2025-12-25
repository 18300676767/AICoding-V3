import { escapeHtml, normalizeFilePath } from './formatUtils.js';
import { renderDiffCodeBlock } from '../view/diffRenderer.js';
import { isDiffFormat } from './diffParser.js';
import { renderCommandBlock } from '../view/commandRenderer.js';

function renderInlineTextSegment(text, context) {
  if (!text) {
    return '';
  }

  const lines = text.split('\n');
  let result = '';
  let commandBuffer = [];
  let commandComment = '';
  let inCommandSequence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    
    // 匹配 Markdown 标题（##、###、#### 等）
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      // 如果之前有命令缓冲，先渲染
      if (commandBuffer.length > 0) {
        result += renderCommandBlock(commandBuffer.join('\n'), 0);
        commandBuffer = [];
        commandComment = '';
        inCommandSequence = false;
      }
      
      const [, hashes, content] = headingMatch;
      const level = hashes.length;
      const headingTag = `h${Math.min(level + 1, 6)}`;
      result += `<${headingTag} class="message-heading message-heading-${level}">${escapeHtml(content)}</${headingTag}>`;
      continue;
    }
    
    // 匹配"语言："或"文件："行
    const metaMatch = trimmed.match(/^(?:[-*•·]\s*|\d+[.)]\s*|[#/]+\s*)?(语言|文件)\s*[:：]\s*(.+)$/);
    if (metaMatch) {
      // 如果之前有命令缓冲，先渲染
      if (commandBuffer.length > 0) {
        result += renderCommandBlock(commandBuffer.join('\n'), 0);
        commandBuffer = [];
        commandComment = '';
        inCommandSequence = false;
      }
      
      const [, label, value] = metaMatch;
      const typeClass = label === '语言' ? 'language' : 'file';
      if (typeClass === 'language') {
        context.language = value.trim();
      } else {
        const normalizedPath = normalizeFilePath(value.trim());
        context.file = normalizedPath;
        result += `<div class="message-meta message-meta-${typeClass}"><span class="message-meta-label">${escapeHtml(label)}</span><span class="message-meta-value">${escapeHtml(normalizedPath)}</span></div>`;
      }
      continue;
    }
    
    // 检测命令模式：`# 注释` 后跟命令
    // 匹配以 # 开头的注释行（中文注释，如 "# 启动所有服务"）
    const commentMatch = trimmed.match(/^#\s*(.+)$/);
    if (commentMatch) {
      // 如果之前有命令缓冲，先渲染
      if (commandBuffer.length > 0) {
        result += renderCommandBlock(commandBuffer.join('\n'), 0);
        commandBuffer = [];
      }
      commandComment = commentMatch[1];
      inCommandSequence = true;
      // 注释行也显示出来
      result += `<p class="message-text-line message-command-comment">${escapeHtml(line)}</p>`;
      continue;
    }
    
    // 如果处于命令序列中，且当前行看起来像命令（不以 # 开头，不是空行，可能包含命令字符）
    if (inCommandSequence && trimmed && !trimmed.startsWith('#') && !trimmed.startsWith('//')) {
      // 检查是否像命令（包含常见命令字符或模式）
      const looksLikeCommand = /^[a-zA-Z_][a-zA-Z0-9_\-\.\/\s]*$/.test(trimmed) || 
                               trimmed.includes(' ') || 
                               trimmed.startsWith('./') ||
                               trimmed.startsWith('npm ') ||
                               trimmed.startsWith('docker') ||
                               trimmed.startsWith('git ');
      
      if (looksLikeCommand) {
        commandBuffer.push(trimmed);
        continue;
      } else {
        // 不像命令，结束命令序列
        if (commandBuffer.length > 0) {
          result += renderCommandBlock(commandBuffer.join('\n'), 0);
          commandBuffer = [];
        }
        inCommandSequence = false;
        commandComment = '';
      }
    } else if (inCommandSequence && trimmed === '') {
      // 空行，如果之前有命令，渲染它
      if (commandBuffer.length > 0) {
        result += renderCommandBlock(commandBuffer.join('\n'), 0);
        commandBuffer = [];
        commandComment = '';
      }
      inCommandSequence = false;
    }
    
    // 匹配粗体文本（**文本**）
    if (trimmed.includes('**')) {
      // 如果之前有命令缓冲，先渲染
      if (commandBuffer.length > 0) {
        result += renderCommandBlock(commandBuffer.join('\n'), 0);
        commandBuffer = [];
        commandComment = '';
        inCommandSequence = false;
      }
      
      let escaped = escapeHtml(trimmed);
      escaped = escaped.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      result += `<p class="message-text-line message-text-bold">${escaped}</p>`;
      continue;
    }
    
    // 普通文本行
    if (trimmed === '') {
      result += '<br>';
    } else {
      result += `<p class="message-text-line">${escapeHtml(line)}</p>`;
    }
  }

  // 处理最后剩余的命令缓冲
  if (commandBuffer.length > 0) {
    result += renderCommandBlock(commandBuffer.join('\n'), 0);
  }

  return result;
}

function renderGenericCodeBlock(code, language) {
  const escaped = escapeHtml(code);
  const copyButton = `<button class="action-button action-copy code-block-copy" data-action="copy_content" data-content="${escapeHtml(code)}" title="Copy code">Copy</button>`;
  return `<div class="code-block-wrapper">
    <div class="code-block-header">
      ${copyButton}
    </div>
    <pre class="code-block"><code data-language="${escapeHtml(language || '')}">${escaped}</code></pre>
  </div>`;
}

function renderCodeBlock(language, code, context, extensionUri = '') {
  const trimmed = code.replace(/^\s+|\s+$/g, '');
  
  // 检查是否为 diff 格式
  const detectedLanguage = language || context.language || '';
  if (detectedLanguage === 'diff' || isDiffFormat(trimmed)) {
    return renderDiffCodeBlock(trimmed, detectedLanguage, context, extensionUri);
  }
  
  // 检查是否为命令块（bash, sh, shell, cmd, powershell）
  const commandLanguages = ['bash', 'sh', 'shell', 'cmd', 'powershell'];
  if (commandLanguages.includes(detectedLanguage.toLowerCase())) {
    // 渲染为命令块（带 Run 和 Copy 按钮）
    return renderCommandBlock(trimmed, 0);
  }
  
  // 普通代码块渲染
  return renderGenericCodeBlock(trimmed, detectedLanguage || 'text');
}

export function processMessageContent(text, extensionUri = '', imgBaseUri = '') {
  if (!text) {
    return '';
  }

  const codeFenceRegex = /```(\w+)?\s*([\s\S]*?)```/g;
  const context = { language: '', file: '', imgBaseUri: imgBaseUri };
  let lastIndex = 0;
  let result = '';
  let match;

  while ((match = codeFenceRegex.exec(text)) !== null) {
    const [fullMatch, language, code] = match;
    const precedingText = text.slice(lastIndex, match.index);
    
    // 先处理前置文本，提取语言和文件信息到 context
    result += renderInlineTextSegment(precedingText, context);
    
    // 如果代码块内容中包含元信息行（语言：、文件：），提取它们
    // 这处理了模型错误地将元信息行放在代码块内的情况
    if (code) {
      const codeLines = code.split('\n');
      let codeStartIndex = 0;
      let foundLanguage = false;
      let foundFile = false;
      
      // 检查前几行是否包含元信息行
      // 增加检查范围，因为元信息行可能在注释行之后
      for (let i = 0; i < Math.min(20, codeLines.length); i++) {
        const line = codeLines[i].trim();
        
        // 支持多种前缀格式：- * 1. # // 等
        // 注意：需要匹配带注释符号的格式，如 # 语言：Python 或 // 语言：JavaScript
        const metaMatch = line.match(/^(?:[-*•·]\s*|\d+[.)]\s*|[#/]+\s*)?(语言|文件)\s*[:：]\s*(.+)$/);
        if (metaMatch) {
          const [, label, value] = metaMatch;
          if (label === '语言') {
            context.language = value.trim();
            foundLanguage = true;
            // 更新 codeStartIndex 为下一行（跳过这一行）
            codeStartIndex = Math.max(codeStartIndex, i + 1);
          } else if (label === '文件') {
            const normalizedPath = normalizeFilePath(value.trim());
            context.file = normalizedPath;
            foundFile = true;
            // 显示元信息行（在代码块外面）
            result += `<div class="message-meta message-meta-file"><span class="message-meta-label">${escapeHtml(label)}</span><span class="message-meta-value">${escapeHtml(normalizedPath)}</span></div>`;
            // 更新 codeStartIndex 为下一行（跳过这一行）
            codeStartIndex = Math.max(codeStartIndex, i + 1);
          }
        } else if (line === '' && (foundLanguage || foundFile) && codeStartIndex <= i) {
          // 跳过空行（元信息行后的空行）
          codeStartIndex = i + 1;
        } else if (line && !line.startsWith('```')) {
          // 遇到非元信息行且不是代码块标记
          // 如果已经找到了元信息行，遇到非空行且不是元信息行，停止检查
          if (codeStartIndex > 0) {
            // 已经找到了元信息行，遇到实际代码内容，停止检查
            break;
          }
          // 如果还没有找到任何元信息行，且当前行是注释行（以 # 或 // 开头），继续检查
          // 因为元信息行可能在注释行之后
          if (!foundLanguage && !foundFile) {
            // 如果是注释行，继续检查后续行
            if (line.startsWith('#') || line.startsWith('//')) {
              continue;
            }
            // 如果不是注释行，且不是空行，可能是实际代码，停止检查
            break;
          }
        }
      }
      
      // 提取实际代码内容
      let actualCode = codeStartIndex > 0 ? codeLines.slice(codeStartIndex).join('\n') : code;
      
      // 渲染代码块（支持 diff 格式）
      result += renderCodeBlock(language || context.language || '', actualCode, context, extensionUri);
    } else {
      result += renderCodeBlock(language || '', code || '', context, extensionUri);
    }
    
    // 代码块处理完后，重置 context（每个代码块应该有独立的语言和文件信息）
    // 但保留语言信息，因为下一个代码块可能使用相同的语言
    context.file = '';
    lastIndex = match.index + fullMatch.length;
  }

  const remainingText = text.slice(lastIndex);
  result += renderInlineTextSegment(remainingText, context);

  return result;
}

export { escapeHtml };

