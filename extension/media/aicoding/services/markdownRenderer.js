// Markdown 渲染服务
import { createParagraph } from '../view/paragraphView.js';
import { createCodeBlock } from '../view/codeBlockView.js';
import { isValidDiffContent, extractFilePathFromDiff } from '../utils/diffUtils.js';
import { createDiffCardFromCodeBlock } from '../view/diffCardView.js';

/**
 * 检测是否是工具调用的 JSON
 * 工具调用格式：{"tool":"xxx","params":{...}}
 */
function isToolCallJson(content, lang) {
  if (!content || typeof content !== 'string') {
    return false;
  }
  
  // 只检查 json 或 text 类型的代码块
  const normalizedLang = (lang || '').toLowerCase();
  if (normalizedLang !== 'json' && normalizedLang !== 'text') {
    return false;
  }
  
  // 尝试解析 JSON
  try {
    const parsed = JSON.parse(content.trim());
    // 检查是否包含 tool 和 params 字段（工具调用的特征）
    if (parsed && typeof parsed === 'object' && 'tool' in parsed && 'params' in parsed) {
      return true;
    }
  } catch (e) {
    // 不是有效的 JSON，继续检查字符串模式
  }
  
  // 检查字符串模式：包含 "tool" 和 "params" 字段
  const trimmed = content.trim();
  if (trimmed.startsWith('{') && trimmed.includes('"tool"') && trimmed.includes('"params"')) {
    return true;
  }
  
  return false;
}

/**
 * 渲染 Markdown 内容
 * @param {string} markdown - Markdown 文本
 * @param {boolean} skipDiffCards - 是否跳过 diff 卡片（已由其他地方创建）
 * @returns {DocumentFragment} 渲染后的 DOM 片段
 */
export function renderMarkdown(markdown = '', skipDiffCards = false) {
  const fragment = document.createDocumentFragment();
  
  // 确保 markdown 是字符串
  if (markdown && typeof markdown !== 'string') {
    console.warn('[MarkdownRenderer] markdown 不是字符串，类型:', typeof markdown, markdown);
    if (typeof markdown === 'object') {
      markdown = JSON.stringify(markdown, null, 2);
    } else {
      markdown = String(markdown);
    }
  }
  
  if (!markdown) {
    return fragment;
  }
  
  // 如果 skipDiffCards 为 true，说明卡片已经由 createDiffBlock 创建，这里只处理文本
  // 但仍然需要处理不完整的 diff 代码块（流式输出中）

  // 改进的正则表达式：支持可选的换行符，更健壮地匹配代码块
  const codeBlockRegex = /```([\w-]+)?\s*(\n|$)([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  const processedIndices = new Set();

  // 找到所有不完整的 diff 代码块（按出现顺序）
  const incompleteDiffRegex = /```diff\s*\n([\s\S]*?)$/g;
  const incompleteBlocks = [];
  let incompleteMatch;
  const incompleteIndices = new Set(); // 用于跟踪已处理的不完整代码块索引
  
  // 收集所有不完整的 diff 代码块
  while ((incompleteMatch = incompleteDiffRegex.exec(markdown)) !== null) {
    const startIndex = incompleteMatch.index;
    const content = incompleteMatch[1] || '';
    
    // 避免重复处理同一个不完整代码块
    if (incompleteIndices.has(startIndex)) {
      continue;
    }
    
    // 检查这个开始标记是否已经被完整代码块处理过
    let isProcessed = false;
    for (const processedIndex of processedIndices) {
      // 检查是否在已处理的代码块范围内
      if (startIndex >= processedIndex) {
        // 检查是否在已处理代码块的结束位置之前
        const processedEnd = markdown.indexOf('```', processedIndex + 3);
        if (processedEnd > startIndex && processedEnd !== -1) {
          isProcessed = true;
          break;
        }
      }
    }
    
    if (!isProcessed) {
      // 修复：验证内容是否为真正的 diff 格式，避免将自然语言误判为 diff
      if (isValidDiffContent(content)) {
        incompleteBlocks.push({
          index: startIndex,
          content: content
        });
        incompleteIndices.add(startIndex);
      }
    }
  }

  // 修复：合并处理完整代码块和不完整代码块，按它们在 markdown 中的位置顺序处理
  const allBlocks = [];
  
  // 收集所有完整的代码块（使用 Set 避免重复）
  const processedBlockIndices = new Set();
  while ((match = codeBlockRegex.exec(markdown)) !== null) {
    // 避免重复处理同一个代码块
    if (!processedBlockIndices.has(match.index)) {
      allBlocks.push({
        type: 'complete',
        index: match.index,
        endIndex: match.index + match[0].length,
        lang: (match[1] || '').trim().toLowerCase(),
        content: (match[3] || '').trim(),
        match: match[0]
      });
      processedBlockIndices.add(match.index);
    }
  }
  
  // 收集所有不完整的 diff 代码块
  incompleteBlocks.forEach((block, i) => {
    if (block.index >= lastIndex) {
      allBlocks.push({
        type: 'incomplete',
        index: block.index,
        endIndex: block.index + 7 + block.content.length, // ```diff\n + content
        content: block.content,
        incompleteIndex: i
      });
    }
  });
  
  // 按位置排序，确保按顺序处理
  allBlocks.sort((a, b) => a.index - b.index);
  
  // 按顺序处理所有代码块和它们之间的文本
  // 用于去重：跟踪已处理的 diff 文件路径和内容 hash，避免重复渲染相同的 diff 卡片
  const processedDiffPaths = new Set();
  const processedDiffHashes = new Set(); // 用于去重没有文件路径的 diff（如 unknown）
  
  // 简单的字符串 hash 函数（用于去重）
  function simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // 转换为 32 位整数
    }
    return hash.toString(36);
  }
  
  for (const block of allBlocks) {
    // 处理代码块之前的文本
    const preceding = markdown.slice(lastIndex, block.index);
    if (preceding.length > 0 && preceding.trim()) {
      fragment.append(createParagraph(preceding));
    }
    
    // 处理代码块本身
    if (block.type === 'complete') {
      const lang = block.lang;
      const codeContent = block.content;
      
      if (lang === 'diff') {
        // 如果 skipDiffCards 为 true，说明卡片已经由 createDiffBlock 创建，这里跳过
        if (!skipDiffCards && codeContent) {
          // 提取文件路径用于去重
          const filePath = extractFilePathFromDiff(codeContent);
          const normalizedPath = filePath && filePath !== 'unknown' 
            ? filePath.replace(/^[\/\\]+/, '') 
            : null;
          
          // 去重逻辑：优先使用文件路径，如果没有路径则使用内容 hash
          let shouldSkip = false;
          if (normalizedPath) {
            // 如果这个文件路径已经处理过，跳过（避免重复渲染）
            if (processedDiffPaths.has(normalizedPath)) {
              shouldSkip = true;
            } else {
              processedDiffPaths.add(normalizedPath);
            }
          } else {
            // 对于没有文件路径的 diff（如 unknown），使用内容 hash 去重
            const contentHash = simpleHash(codeContent.trim());
            if (processedDiffHashes.has(contentHash)) {
              shouldSkip = true;
            } else {
              processedDiffHashes.add(contentHash);
            }
          }
          
          if (shouldSkip) {
            lastIndex = block.endIndex;
            processedIndices.add(block.index);
            continue;
          }
          
          // 为 diff 代码块创建卡片包装
          const card = document.createElement('div');
          card.className = 'workspace-change-card';
          card.append(createDiffCardFromCodeBlock(codeContent));
          fragment.append(card);
        }
      } else {
        // 检查是否是工具调用的 JSON，如果是则跳过渲染（避免显示工具调用的 JSON）
        if (isToolCallJson(codeContent, lang)) {
          // 跳过工具调用的 JSON，不渲染
          lastIndex = block.endIndex;
          processedIndices.add(block.index);
          continue;
        }
        
        // 对于 text 类型的代码块，如果内容较短且不需要特殊格式，直接作为普通文本显示
        const normalizedLang = (lang || '').toLowerCase().trim();
        const isTextType = normalizedLang === 'text' || normalizedLang === '';
        const lineCount = codeContent.split('\n').length;
        const isShortText = lineCount <= 3 && codeContent.length < 200;
        
        if (isTextType && isShortText) {
          // 短文本直接作为段落显示，但保留换行
          const textContent = codeContent.trim();
          if (textContent) {
            // 使用段落显示，但保留换行符（使用 <br>）
            const textParagraph = document.createElement('p');
            textParagraph.className = 'markdown-text-block';
            textParagraph.style.whiteSpace = 'pre-wrap';
            textParagraph.textContent = textContent;
            fragment.append(textParagraph);
          }
        } else {
          // 长文本或需要复制的文本，使用代码块格式
          fragment.append(createCodeBlock(block.lang || '', codeContent));
        }
      }
      lastIndex = block.endIndex;
      processedIndices.add(block.index);
    } else {
      // 处理不完整的 diff 代码块
      if (block.content.trim()) {
        // 提取文件路径用于去重
        const filePath = extractFilePathFromDiff(block.content);
        const normalizedPath = filePath && filePath !== 'unknown' 
          ? filePath.replace(/^[\/\\]+/, '') 
          : null;
        
        // 去重逻辑：优先使用文件路径，如果没有路径则使用内容 hash
        let shouldSkip = false;
        if (normalizedPath) {
          // 如果这个文件路径已经处理过，跳过（避免重复渲染）
          if (processedDiffPaths.has(normalizedPath)) {
            shouldSkip = true;
          } else {
            processedDiffPaths.add(normalizedPath);
          }
        } else {
          // 对于没有文件路径的 diff（如 unknown），使用内容 hash 去重
          const contentHash = simpleHash(block.content.trim());
          if (processedDiffHashes.has(contentHash)) {
            shouldSkip = true;
          } else {
            processedDiffHashes.add(contentHash);
          }
        }
        
        if (shouldSkip) {
          lastIndex = block.endIndex;
          continue;
        }
        
        // 创建不完整的卡片占位符
        const card = document.createElement('div');
        card.className = 'workspace-change-card';
        card.setAttribute('data-incomplete', 'true');
        card.setAttribute('data-incomplete-index', block.incompleteIndex.toString());
        card.append(createDiffCardFromCodeBlock(block.content));
        fragment.append(card);
      }
      lastIndex = block.endIndex;
    }
  }

  // 处理剩余的文本（在所有代码块之后的内容，如果有的话）
  if (lastIndex < markdown.length) {
    const remaining = markdown.slice(lastIndex);
    if (remaining.length > 0 && remaining.trim()) {
      fragment.append(createParagraph(remaining));
    }
  }

  return fragment;
}

/**
 * 预处理 Markdown 用于显示（移除已解析的 diff 代码块）
 */
export function preprocessMarkdownForDisplay(item) {
  const original = (item?.markdownText || '').trim();
  if (!original) {
    return '';
  }

  const hasWorkspaceChange = !!(item && item.workspaceChange && Array.isArray(item.workspaceChange.files) && item.workspaceChange.files.length > 0);
  let text = original;

  // 无论是否有 workspaceChange，都要删除完整的 ```diff 代码块
  text = text.replace(/```diff\s*\n([\s\S]*?)```/gi, (match, diffContent) => {
    const filePath = extractFilePathFromDiff(diffContent);
    if (filePath && filePath !== 'unknown') {
      return '';
    }
    return match;
  });
  
  if (hasWorkspaceChange) {
    // 移除"语言：/文件："元信息行
    text = text.replace(/^[ \t]*语言[:：].*$/gm, '');
    text = text.replace(/^[ \t]*文件[:：].*$/gm, '');

    // 构建已解析文件的路径集合
    const parsedFilePaths = new Set();
    if (item.workspaceChange?.files) {
      item.workspaceChange.files.forEach((file) => {
        if (file.filePath) {
          parsedFilePaths.add(file.filePath);
          const normalized = file.filePath.replace(/^[\/\\]+/, '');
          if (normalized !== file.filePath) {
            parsedFilePaths.add(normalized);
          }
        }
      });
    }

    // 移除裸 diff 文本块（以 diff --git 开头，且不在代码块中的文本）
    const lines = text.split('\n');
    const output = [];
    let inDiff = false;
    let currentDiffLines = [];
    
    const isDiffHeader = (line) => /^diff --git\s+/i.test(line);
    const isDiffBodyLine = (line) =>
      /^(diff --git\s+|index\s+|@@ |--- |\+\+\+ |\+|-| )[^\r\n]*/.test(line);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      if (!inDiff && isDiffHeader(line)) {
        inDiff = true;
        currentDiffLines = [line];
        continue;
      }

      if (inDiff) {
        currentDiffLines.push(line);
        
        if (line.trim() === '') {
          const diffText = currentDiffLines.join('\n');
          const filePath = extractFilePathFromDiff(diffText);
          const normalizedPath = filePath.replace(/^[\/\\]+/, '');
          
          if (parsedFilePaths.has(filePath) || parsedFilePaths.has(normalizedPath)) {
            inDiff = false;
            currentDiffLines = [];
            continue;
          } else {
            output.push(...currentDiffLines);
            inDiff = false;
            currentDiffLines = [];
            continue;
          }
        }
        
        if (!isDiffBodyLine(line)) {
          const diffText = currentDiffLines.join('\n');
          const filePath = extractFilePathFromDiff(diffText);
          const normalizedPath = filePath.replace(/^[\/\\]+/, '');
          
          if (parsedFilePaths.has(filePath) || parsedFilePaths.has(normalizedPath)) {
            inDiff = false;
            currentDiffLines = [];
          } else {
            output.push(...currentDiffLines);
            inDiff = false;
            currentDiffLines = [];
          }
          output.push(line);
        }
      } else {
        output.push(line);
      }
    }

    // 处理最后可能残留的 diff
    if (inDiff && currentDiffLines.length > 0) {
      const diffText = currentDiffLines.join('\n');
      const filePath = extractFilePathFromDiff(diffText);
      const normalizedPath = filePath.replace(/^[\/\\]+/, '');
      
      if (!parsedFilePaths.has(filePath) && !parsedFilePaths.has(normalizedPath)) {
        output.push(...currentDiffLines);
      }
    }

    text = output.join('\n').trim();
  }

  return text;
}

