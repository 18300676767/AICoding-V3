/**
 * Diff 元数据提取工具
 * 从 Markdown 文本中解析 diff 块，提取文件路径和内容，构建 Gemini webview 需要的元数据
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export interface ParsedDiffFile {
  filePath: string;
  isNewFile: boolean;
  newText: string;
  oldText?: string;
  language?: string;
  diffText: string;
  addedLines: number;
  removedLines: number;
}

export interface WorkspaceChangeFile {
  filePath: string;
  newText: string;
  oldText?: string;
  language?: string;
  diffText?: string;
  addedLines?: number;
  removedLines?: number;
  isNewFile?: boolean;
  accepted?: boolean;
  rejected?: boolean;
}

export interface WorkspaceChange {
  files: WorkspaceChangeFile[];
}

/**
 * 从 diff 内容中提取文件路径
 */
function extractFilePathFromDiff(diffContent: string): string | null {
  // 匹配 diff --git a/path b/path 格式
  const gitDiffMatch = diffContent.match(/^diff --git\s+a\/(.+?)\s+b\/(.+?)$/m);
  if (gitDiffMatch) {
    // 使用 b/ 路径（新文件路径）
    return gitDiffMatch[2].trim();
  }

  // 匹配 +++ b/path 格式
  const plusMatch = diffContent.match(/^\+\+\+\s+b\/(.+?)$/m);
  if (plusMatch) {
    return plusMatch[1].trim();
  }

  // 匹配 --- a/path 格式（作为备选）
  const minusMatch = diffContent.match(/^---\s+a\/(.+?)$/m);
  if (minusMatch) {
    return minusMatch[1].trim();
  }

  return null;
}

/**
 * 从 diff 内容中提取新文件内容（只包含 + 行）
 */
function extractNewTextFromDiff(diffContent: string): string {
  const lines = diffContent.split('\n');
  const contentLines: string[] = [];
  let inHunk = false;

  for (const line of lines) {
    // 跳过 diff 头部信息
    if (
      line.startsWith('diff --git') ||
      line.startsWith('index ') ||
      line.startsWith('--- a/') ||
      line.startsWith('--- /dev/null') ||
      line.startsWith('+++ b/') ||
      line.startsWith('+++ /dev/null')
    ) {
      continue;
    }

    // 检测 hunk 头
    if (line.startsWith('@@') && line.includes('@@')) {
      inHunk = true;
      continue;
    }

    // 处理 hunk 内的内容
    if (inHunk) {
      // 提取新增的行（以 + 开头，但不是 +++）
      if (line.startsWith('+') && !line.startsWith('+++')) {
        contentLines.push(line.substring(1)); // 去掉 + 前缀
      } else if (line.startsWith(' ') && inHunk) {
        // 保留上下文行（以空格开头）
        contentLines.push(line.substring(1));
      }
      // 忽略删除的行（以 - 开头，但不是 ---）
    } else if (!line.startsWith('-') && !line.startsWith('+') && line.trim() !== '') {
      // 如果没有 hunk 标记，可能是简单格式，保留非 diff 标记行
      contentLines.push(line);
    }
  }

  return contentLines.join('\n');
}

/**
 * 从 diff 内容中提取旧文件内容（只包含 - 行和上下文）
 */
function extractOldTextFromDiff(diffContent: string, workspaceRoot: string, filePath: string): string | undefined {
  // 如果是新文件，没有旧内容
  if (diffContent.includes('--- /dev/null')) {
    return undefined;
  }

  // 尝试读取现有文件
  const fullPath = path.join(workspaceRoot, filePath);
  if (fs.existsSync(fullPath)) {
    try {
      return fs.readFileSync(fullPath, 'utf-8');
    } catch {
      return undefined;
    }
  }

  return undefined;
}

/**
 * 检测文件语言（从文件扩展名或代码块语言）
 */
function detectLanguage(filePath: string, diffContent?: string): string | undefined {
  // 从文件路径提取扩展名
  const ext = path.extname(filePath).toLowerCase();
  const extMap: Record<string, string> = {
    '.js': 'javascript',
    '.ts': 'typescript',
    '.py': 'python',
    '.java': 'java',
    '.cpp': 'cpp',
    '.c': 'c',
    '.cs': 'csharp',
    '.go': 'go',
    '.rs': 'rust',
    '.php': 'php',
    '.rb': 'ruby',
    '.swift': 'swift',
    '.kt': 'kotlin',
    '.html': 'html',
    '.css': 'css',
    '.json': 'json',
    '.xml': 'xml',
    '.yaml': 'yaml',
    '.yml': 'yaml',
    '.md': 'markdown',
    '.sh': 'bash',
    '.bat': 'batch',
    '.ps1': 'powershell'
  };

  if (ext && extMap[ext]) {
    return extMap[ext];
  }

  return undefined;
}

/**
 * 解析 Markdown 文本中的所有 diff 块
 */
export function parseDiffBlocksFromMarkdown(
  markdownText: string,
  workspaceRoot?: string
): ParsedDiffFile[] {
  const results: ParsedDiffFile[] = [];

  // 匹配所有 ```diff 代码块
  const diffBlockRegex = /```diff\s*\n([\s\S]*?)```/g;
  let match;

  while ((match = diffBlockRegex.exec(markdownText)) !== null) {
    const diffContent = match[1].trim();
    if (!diffContent) continue;

    const filePath = extractFilePathFromDiff(diffContent);
    if (!filePath) continue;

    const newText = extractNewTextFromDiff(diffContent);
    const isNewFile = diffContent.includes('--- /dev/null');
    const oldText = workspaceRoot
      ? extractOldTextFromDiff(diffContent, workspaceRoot, filePath)
      : undefined;
    const language = detectLanguage(filePath, diffContent);
    const { addedLines, removedLines } = summarizeDiffLines(diffContent);

    results.push({
      filePath,
      isNewFile,
      newText,
      oldText,
      language,
      diffText: diffContent,
      addedLines,
      removedLines
    });
  }

  return results;
}

function summarizeDiffLines(diffContent: string): { addedLines: number; removedLines: number } {
  const lines = diffContent.split('\n');
  let addedLines = 0;
  let removedLines = 0;
  for (const line of lines) {
    if (
      line.startsWith('diff --git') ||
      line.startsWith('index ') ||
      line.startsWith('--- ') ||
      line.startsWith('+++ ')
    ) {
      continue;
    }
    if (line.startsWith('+')) {
      addedLines += 1;
    } else if (line.startsWith('-')) {
      removedLines += 1;
    }
  }
  return { addedLines, removedLines };
}

/**
 * 构建 workspaceChange 文件项（Gemini webview 格式）
 */
function buildWorkspaceChangeFile(
  parsedFile: ParsedDiffFile
): WorkspaceChangeFile {
  return {
    filePath: parsedFile.filePath,
    newText: parsedFile.newText,
    oldText: parsedFile.oldText,
    language: parsedFile.language,
    diffText: parsedFile.diffText,
    addedLines: parsedFile.addedLines,
    removedLines: parsedFile.removedLines,
    isNewFile: parsedFile.isNewFile,
    accepted: false
  };
}

/**
 * 从 markdown 文本中提取并构建 workspaceChange 元数据（Gemini webview 格式）
 * 返回单个 WorkspaceChange 对象，包含所有文件的 files 数组
 */
export function extractWorkspaceChange(
  markdownText: string,
  workspaceRoot?: string
): WorkspaceChange | null {
  const parsedFiles = parseDiffBlocksFromMarkdown(markdownText, workspaceRoot);
  
  if (parsedFiles.length === 0) {
    return null;
  }

  return {
    files: parsedFiles.map(buildWorkspaceChangeFile)
  };
}

