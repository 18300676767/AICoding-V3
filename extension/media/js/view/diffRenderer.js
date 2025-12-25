/**
 * Diff 渲染器模块
 * 职责：渲染 diff 格式的代码块，包含元信息、操作按钮等
 */

import { escapeHtml } from '../utils/formatUtils.js';
import { parseDiffBlock } from '../utils/diffParser.js';

/**
 * 渲染 diff 代码块
 * @param {string} code - diff 代码内容
 * @param {string} language - 语言类型
 * @param {Object} context - 上下文信息（包含 file、language 等）
 * @param {string} extensionUri - 扩展 URI（用于图片路径）
 * @returns {string} HTML 字符串
 */
export function renderDiffCodeBlock(code, language, context, extensionUri = '') {
  const parsed = parseDiffBlock(code);
  const filePath = context.file || '';
  const lang = language || context.language || 'diff';
  const addedLines = parsed.addedLines || 0;
  const removedLines = parsed.removedLines || 0;

  // 图片路径（从 imgBaseUri 获取，如果未提供则从 extensionUri 构建）
  // imgBaseUri 应该通过 webview.asWebviewUri 转换，确保可以访问
  let imgBasePath = '';
  if (context.imgBaseUri) {
    imgBasePath = context.imgBaseUri.endsWith('/') ? context.imgBaseUri : `${context.imgBaseUri}/`;
  } else if (extensionUri) {
    // 降级方案：从 extensionUri 构建
    imgBasePath = extensionUri.endsWith('/') ? `${extensionUri}src/img/` : `${extensionUri}/src/img/`;
  }
  const expandIcon = `${imgBasePath}1.png`;
  const collapseIcon = `${imgBasePath}2.png`;

  // 生成唯一 ID
  const blockId = `diff-block-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // 渲染 diff 行
  const diffLines = renderDiffLines(code);

  return `
    <div class="diff-block-wrapper" data-block-id="${blockId}">
      <!-- 上一行：语言、文件名、行数、copy按钮、命令行操作 -->
      <div class="diff-header">
        <div class="diff-meta">
          ${lang ? `<span class="diff-language">${escapeHtml(lang)}</span>` : ''}
          ${filePath ? `<span class="diff-file">${escapeHtml(filePath)}</span>` : ''}
          ${addedLines > 0 || removedLines > 0 ? `
            <span class="diff-stats">
              <span class="diff-added">+${addedLines}</span>
              <span class="diff-removed">-${removedLines}</span>
            </span>
          ` : ''}
        </div>
        <div class="diff-actions-top">
          <button class="action-button action-copy diff-copy-btn" 
                  data-action="copy_content" 
                  data-content="${escapeHtml(code)}" 
                  title="Copy diff">
            Copy
          </button>
          ${extractCommandBlocks(code).map(cmd => `
            <button class="action-button action-run command-run-btn" 
                    data-action="run_command" 
                    data-command="${escapeHtml(cmd)}" 
                    title="Run command">
              Run
            </button>
            <button class="action-button action-copy command-copy-btn" 
                    data-action="copy_content" 
                    data-content="${escapeHtml(cmd)}" 
                    title="Copy command">
              Copy
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Diff 内容 -->
      <div class="diff-content-wrapper">
        <pre class="diff-block"><code>${diffLines}</code></pre>
      </div>

      <!-- 下一行：accept、reject、折叠按钮 -->
      <div class="diff-footer">
        <div class="diff-actions-bottom">
          <button class="action-button action-accept" 
                  data-action="accept_diff" 
                  data-path="${escapeHtml(filePath)}" 
                  data-content="${escapeHtml(code)}"
                  title="Accept changes">
            Accept
          </button>
          <button class="action-button action-reject" 
                  data-action="reject_block" 
                  data-path="${escapeHtml(filePath)}"
                  title="Reject changes">
            Reject
          </button>
          <button class="action-button action-toggle diff-toggle-btn" 
                  data-action="toggle_diff" 
                  data-block-id="${blockId}"
                  title="Toggle code block">
            <img src="${collapseIcon}" alt="Collapse" class="diff-toggle-icon" data-expanded="true">
          </button>
        </div>
      </div>
    </div>
  `;
}

/**
 * 渲染 diff 行（高亮增删）
 * @param {string} code - diff 代码
 * @returns {string} HTML 字符串
 */
function renderDiffLines(code) {
  const lines = code.split('\n');
  return lines.map((line, index) => {
    const escaped = escapeHtml(line);
    if (line.startsWith('+') && !line.startsWith('+++')) {
      return `<span class="diff-line diff-line-added" data-line="${index}">${escaped}</span>`;
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      return `<span class="diff-line diff-line-removed" data-line="${index}">${escaped}</span>`;
    } else if (line.startsWith('@@')) {
      return `<span class="diff-line diff-line-hunk" data-line="${index}">${escaped}</span>`;
    } else {
      return `<span class="diff-line diff-line-context" data-line="${index}">${escaped}</span>`;
    }
  }).join('\n');
}

/**
 * 从代码中提取命令行块
 * @param {string} code - 代码内容
 * @returns {string[]} 命令列表
 */
function extractCommandBlocks(code) {
  const commands = [];
  const lines = code.split('\n');
  let inCommandBlock = false;
  let currentCommand = '';

  for (const line of lines) {
    const trimmed = line.trim();
    // 检测命令行块（通常以 # 或 // 开头的注释行，包含"运行命令"等关键词）
    if (trimmed.match(/^#+\s*(运行命令|运行|命令|Run|Command)/i) || 
        trimmed.match(/^\/\/\s*(运行命令|运行|命令|Run|Command)/i)) {
      inCommandBlock = true;
      currentCommand = '';
      continue;
    }

    if (inCommandBlock) {
      // 检测代码块结束
      if (trimmed.startsWith('```')) {
        inCommandBlock = false;
        if (currentCommand.trim()) {
          commands.push(currentCommand.trim());
        }
        currentCommand = '';
        continue;
      }

      // 检测 bash 代码块中的命令
      if (trimmed.startsWith('```bash') || trimmed.startsWith('```sh')) {
        continue;
      }

      // 收集命令（跳过注释和空行）
      if (trimmed && !trimmed.startsWith('#') && !trimmed.startsWith('//')) {
        currentCommand += line + '\n';
      }
    }
  }

  if (currentCommand.trim()) {
    commands.push(currentCommand.trim());
  }

  return commands;
}

