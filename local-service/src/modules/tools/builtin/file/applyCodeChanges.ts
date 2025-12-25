/**
 * 应用代码变更工具
 * 解析diff格式的代码变更并应用到文件
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';
import { logger } from '../../../observability/logger';

/**
 * 变更信息
 */
interface CodeChange {
  filePath?: string;  // 可选，优先从 diff 中提取
  diff: string;
  isNewFile?: boolean;
}

/**
 * 从diff内容中提取文件路径
 */
function extractFilePathFromDiff(diffContent: string): string | null {
  if (!diffContent || typeof diffContent !== 'string') {
    return null;
  }
  
  // 匹配 diff --git a/path b/path 格式
  const gitDiffMatch = diffContent.match(/^diff --git\s+a\/(.+?)\s+b\/(.+?)$/m);
  if (gitDiffMatch && gitDiffMatch[2]) {
    const path = gitDiffMatch[2].trim();
    if (path && path !== '/dev/null') {
      return path;
    }
  }

  // 匹配 +++ b/path 格式
  const plusMatch = diffContent.match(/^\+\+\+\s+b\/(.+?)$/m);
  if (plusMatch && plusMatch[1]) {
    const path = plusMatch[1].trim();
    if (path && path !== '/dev/null') {
      return path;
    }
  }

  // 匹配 +++ /path 格式（无 b/ 前缀）
  const plusMatch2 = diffContent.match(/^\+\+\+\s+\/(.+?)$/m);
  if (plusMatch2 && plusMatch2[1]) {
    const path = plusMatch2[1].trim();
    if (path && path !== 'dev/null') {
      return path;
    }
  }

  // 匹配 --- a/path 格式（作为备选，但排除 /dev/null）
  const minusMatch = diffContent.match(/^---\s+a\/(.+?)$/m);
  if (minusMatch && minusMatch[1]) {
    const path = minusMatch[1].trim();
    if (path && path !== '/dev/null' && !path.includes('dev/null')) {
      return path;
    }
  }

  return null;
}

/**
 * 从响应文本中提取文件路径（从"文件："元信息行）
 */
function extractFilePathFromMetadata(responseText: string): string | null {
  if (!responseText || typeof responseText !== 'string') {
    return null;
  }
  
  // 匹配 "文件：路径" 格式（支持中英文冒号）
  const fileMetaMatch = responseText.match(/^文件\s*[:：]\s*(.+?)$/m);
  if (fileMetaMatch && fileMetaMatch[1]) {
    const path = fileMetaMatch[1].trim();
    if (path) {
      return path;
    }
  }
  
  // 匹配 "file: 路径" 格式
  const fileMetaMatchEn = responseText.match(/^file\s*[:：]\s*(.+?)$/mi);
  if (fileMetaMatchEn && fileMetaMatchEn[1]) {
    const path = fileMetaMatchEn[1].trim();
    if (path) {
      return path;
    }
  }
  
  return null;
}

/**
 * 从diff内容中提取新文件内容
 */
function extractNewTextFromDiff(diffContent: string): string {
  const lines = diffContent.split('\n');
  const contentLines: string[] = [];
  let inHunk = false;

  for (const line of lines) {
    // 跳过diff头部信息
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

    // 检测hunk头
    if (line.startsWith('@@') && line.includes('@@')) {
      inHunk = true;
      continue;
    }

    // 处理hunk内的内容
    if (inHunk) {
      // 提取新增的行（以+开头，但不是+++）
      if (line.startsWith('+') && !line.startsWith('+++')) {
        contentLines.push(line.substring(1)); // 去掉+前缀
      } else if (line.startsWith(' ') && inHunk) {
        // 保留上下文行（以空格开头）
        contentLines.push(line.substring(1));
      }
      // 忽略删除的行（以-开头，但不是---）
    }
  }

  return contentLines.join('\n');
}

/**
 * 从diff内容中提取旧文件内容（用于备份）
 */
async function extractOldTextFromDiff(diffContent: string, workspaceRoot: string, filePath: string): Promise<string | undefined> {
  const absolutePath = path.resolve(workspaceRoot, filePath);
  
  try {
    // 尝试读取现有文件
    return await fs.readFile(absolutePath, 'utf-8');
  } catch {
    return undefined;
  }
}

/**
 * 将 diff 应用到现有文件内容（智能匹配）
 */
async function applyDiffToContent(
  originalContent: string,
  diffContent: string,
  filePath: string
): Promise<string> {
  const originalLines = originalContent.split('\n');
  const diffLines = diffContent.split('\n');
  
  // 解析 diff hunk
  const hunks: Array<{
    oldStart: number;
    oldCount: number;
    newStart: number;
    newCount: number;
    lines: Array<{ type: 'context' | 'add' | 'remove'; content: string }>;
  }> = [];
  
  let currentHunk: typeof hunks[0] | null = null;
  let inHunk = false;
  
  for (const line of diffLines) {
    // 跳过diff头部信息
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
    
    // 解析 hunk 头：@@ -oldStart,oldCount +newStart,newCount @@
    const hunkMatch = line.match(/^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@/);
    if (hunkMatch) {
      if (currentHunk) {
        hunks.push(currentHunk);
      }
      currentHunk = {
        oldStart: parseInt(hunkMatch[1], 10) - 1, // 转换为 0-based
        oldCount: parseInt(hunkMatch[2] || '1', 10),
        newStart: parseInt(hunkMatch[3], 10) - 1,
        newCount: parseInt(hunkMatch[4] || '1', 10),
        lines: []
      };
      inHunk = true;
      continue;
    }
    
    // 处理 hunk 内容
    if (inHunk && currentHunk) {
      if (line.startsWith(' ')) {
        // 上下文行
        currentHunk.lines.push({ type: 'context', content: line.substring(1) });
      } else if (line.startsWith('-') && !line.startsWith('---')) {
        // 删除行
        currentHunk.lines.push({ type: 'remove', content: line.substring(1) });
      } else if (line.startsWith('+') && !line.startsWith('+++')) {
        // 新增行
        currentHunk.lines.push({ type: 'add', content: line.substring(1) });
      }
    }
  }
  
  if (currentHunk) {
    hunks.push(currentHunk);
  }
  
  // 如果没有解析到 hunk，说明 diff 格式可能不标准，直接提取新内容
  if (hunks.length === 0) {
    logger.warn('local-service.tools', 'applyDiffToContent.noHunks', '无法解析 diff hunk，使用提取模式', {
      filePath
    });
    return extractNewTextFromDiff(diffContent);
  }
  
  // 应用 hunk（从后往前，避免行号变化影响）
  const resultLines = [...originalLines];
  let offset = 0;
  
  for (const hunk of hunks) {
    const targetLine = hunk.oldStart + offset;
    
    // 检查上下文是否匹配（如果行号不匹配，尝试智能匹配）
    let actualLine = targetLine;
    if (targetLine >= 0 && targetLine < resultLines.length) {
      // 检查上下文匹配
      const contextMatched = hunk.lines.length > 0 && 
        hunk.lines[0].type === 'context' &&
        resultLines[targetLine] === hunk.lines[0].content;
      
      if (!contextMatched) {
        // 尝试在附近查找匹配的上下文
        const searchRange = 10; // 搜索范围
        let found = false;
        for (let i = Math.max(0, targetLine - searchRange); i < Math.min(resultLines.length, targetLine + searchRange); i++) {
          if (hunk.lines[0].type === 'context' && resultLines[i] === hunk.lines[0].content) {
            actualLine = i;
            found = true;
            logger.info('local-service.tools', 'applyDiffToContent.contextMatch', '找到匹配的上下文行', {
              filePath,
              expectedLine: targetLine,
              actualLine: i
            });
            break;
          }
        }
        
        if (!found) {
          // 如果找不到匹配，在目标位置插入（可能是新增内容）
          logger.warn('local-service.tools', 'applyDiffToContent.contextMismatch', '上下文不匹配，在目标位置应用', {
            filePath,
            expectedLine: targetLine,
            expectedContext: hunk.lines[0].type === 'context' ? hunk.lines[0].content.substring(0, 50) : 'N/A'
          });
        }
      }
    }
    
    // 应用 hunk
    let removeCount = 0;
    const insertLines: string[] = [];
    
    for (const hunkLine of hunk.lines) {
      if (hunkLine.type === 'remove') {
        removeCount++;
      } else if (hunkLine.type === 'add') {
        insertLines.push(hunkLine.content);
      }
      // context 行用于验证，不操作
    }
    
    // 执行删除和插入
    if (actualLine >= 0 && actualLine < resultLines.length) {
      resultLines.splice(actualLine, removeCount, ...insertLines);
      offset += insertLines.length - removeCount;
    } else {
      // 如果行号超出范围，追加到末尾
      resultLines.push(...insertLines);
    }
  }
  
  return resultLines.join('\n');
}

/**
 * 应用单个文件的diff变更
 */
async function applySingleDiff(
  change: CodeChange,
  workspaceRoot: string,
  createBackup: boolean,
  backupStrategy: 'timestamp' | 'version',
  fullResponseText?: string  // 完整的响应文本，用于提取元信息
): Promise<{ success: boolean; filePath: string; error?: string; backupPath?: string }> {
  const { filePath, diff, isNewFile } = change;

  try {
    // 提取文件路径（优先级：diff > change.filePath > 元信息行）
    let extractedPath = extractFilePathFromDiff(diff);
    
    // 如果从 diff 中无法提取，尝试从元信息行提取
    if (!extractedPath && fullResponseText) {
      extractedPath = extractFilePathFromMetadata(fullResponseText);
    }
    
    const finalPath = extractedPath || filePath;
    
    // 如果仍然无法确定文件路径，返回错误
    if (!finalPath || finalPath.trim() === '') {
      return {
        success: false,
        filePath: 'unknown',
        error: '无法确定文件路径。请确保 diff 格式包含文件路径（如 diff --git a/path b/path），或在元信息行中指定"文件：路径"。'
      };
    }

    // 验证路径
    const pathValidation = validateWorkspacePath(finalPath, workspaceRoot);
    if (!pathValidation.valid) {
      return {
        success: false,
        filePath: finalPath,
        error: pathValidation.reason
      };
    }

    const absolutePath = path.resolve(workspaceRoot, finalPath);

    // 检查文件是否存在
    let fileExists = false;
    let originalContent = '';
    try {
      const stats = await fs.stat(absolutePath);
      if (stats.isFile()) {
        fileExists = true;
        originalContent = await fs.readFile(absolutePath, 'utf-8');
      }
    } catch (error: any) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
      // 文件不存在，继续
    }

    // 如果是新文件（文件不存在或 diff 标记为新文件），直接写入
    if (!fileExists || isNewFile || diff.includes('--- /dev/null')) {
      const newContent = extractNewTextFromDiff(diff);
      const dirPath = path.dirname(absolutePath);
      await fs.mkdir(dirPath, { recursive: true });
      await fs.writeFile(absolutePath, newContent, 'utf-8');
      return {
        success: true,
        filePath: finalPath
      };
    }

    // 对于现有文件，需要智能应用diff
    // 先备份（如果需要）
    let backupPath: string | undefined;
    if (createBackup) {
      try {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupDir = path.join(workspaceRoot, '.aicoding', 'backups');
        await fs.mkdir(backupDir, { recursive: true });
        
        const backupFileName = `${path.basename(finalPath)}.${timestamp}.bak`;
        backupPath = path.join(backupDir, backupFileName);
        await fs.copyFile(absolutePath, backupPath);
      } catch (error: any) {
        logger.warn('local-service.tools', 'applyCodeChanges.backupFailed', '备份失败，继续应用变更', {
          filePath: finalPath,
          error: error.message
        });
      }
    }

    // 智能应用 diff：如果行号匹配，使用 diff 应用；否则，使用内容匹配或直接替换
    const appliedContent = await applyDiffToContent(originalContent, diff, finalPath);
    const dirPath = path.dirname(absolutePath);
    await fs.mkdir(dirPath, { recursive: true });
    await fs.writeFile(absolutePath, appliedContent, 'utf-8');

    return {
      success: true,
      filePath: finalPath,
      backupPath: backupPath ? path.relative(workspaceRoot, backupPath).replace(/\\/g, '/') : undefined
    };
  } catch (error: any) {
    // 尝试从 diff 中提取文件路径作为 fallback
    const fallbackPath = extractFilePathFromDiff(change.diff) || change.filePath || 'unknown';
    return {
      success: false,
      filePath: fallbackPath,
      error: error.message
    };
  }
}

/**
 * 应用代码变更工具定义
 */
export const applyCodeChangesTool: ToolDefinition = {
  name: 'apply_code_changes',
  description: '应用代码变更（diff格式）。用于将LLM生成的代码变更应用到实际文件中。支持多文件变更、备份、预览模式。',
  category: ToolCategory.CODE_MODIFICATION,
  architecture: ToolArchitecture.COMMAND_EXECUTION,
  parameters: {
    type: 'object',
    properties: {
      changes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            filePath: {
              type: 'string',
              description: '文件路径（相对路径）'
            },
            diff: {
              type: 'string',
              description: `diff格式的代码变更。必须使用标准Git diff格式（unified diff format）。

格式要求：
1. 必须包含 diff --git a/<路径> b/<路径> 头部
2. 必须包含 --- a/<路径> 和 +++ b/<路径> 行
3. 必须包含 @@ -start,count +start,count @@ hunk头部
4. 使用相对路径（相对于工作区根目录），使用正斜杠 / 作为路径分隔符
5. 上下文行以空格开头，删除行以 - 开头，新增行以 + 开头

示例：
diff --git a/src/app.ts b/src/app.ts
--- a/src/app.ts
+++ b/src/app.ts
@@ -5,7 +5,9 @@
 function main() {
   console.log('Start');
+  const result = helper();
+  console.log(result);
   console.log('End');
 }

详细规范请参考：docs/development/DIFF_FORMAT_SPECIFICATION.md`
            },
            isNewFile: {
              type: 'boolean',
              description: '是否为新文件（可选）'
            }
          }
        } as any,
        description: '变更列表（diff格式）'
      },
      dryRun: {
        type: 'boolean',
        description: '是否仅预览（不实际应用，默认false）',
        default: false
      },
      createBackup: {
        type: 'boolean',
        description: '是否创建备份（可选，默认true）',
        default: true
      },
      backupStrategy: {
        type: 'string',
        enum: ['timestamp', 'version'],
        description: '备份策略：timestamp（时间戳）、version（版本号）',
        default: 'timestamp'
      }
    },
    required: ['changes']
  },
  permissions: [
    {
      type: 'write',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { changes, dryRun = false, createBackup = true, backupStrategy = 'timestamp' } = params;

    if (!Array.isArray(changes) || changes.length === 0) {
      return {
        success: false,
        error: 'changes参数必须是非空数组'
      };
    }

    try {
      const results: Array<{
        filePath: string;
        success: boolean;
        error?: string;
        backupPath?: string;
        isNewFile?: boolean;
      }> = [];

      // 如果是dry-run模式，只预览不实际应用
      if (dryRun) {
        for (const change of changes) {
          const filePath = extractFilePathFromDiff(change.diff) || change.filePath;
          const isNewFile = change.isNewFile || change.diff.includes('--- /dev/null');
          const newContent = extractNewTextFromDiff(change.diff);
          
          results.push({
            filePath,
            success: true,
            isNewFile,
            backupPath: createBackup ? 'would-be-created' : undefined
          });
        }

        return {
          success: true,
          data: {
            dryRun: true,
            changes: results,
            summary: {
              total: changes.length,
              newFiles: results.filter(r => r.isNewFile).length,
              modifiedFiles: results.filter(r => !r.isNewFile).length
            }
          },
          metadata: {
            duration: Date.now() - startTime
          }
        };
      }

      // 实际应用变更
      for (const change of changes) {
        const result = await applySingleDiff(change, context.workspaceRoot, createBackup, backupStrategy);
        results.push(result);
      }

      const successCount = results.filter(r => r.success).length;
      const failedCount = results.filter(r => !r.success).length;

      logger.info('local-service.tools', 'applyCodeChanges.completed', '代码变更应用完成', {
        total: changes.length,
        success: successCount,
        failed: failedCount,
        traceId: context.traceId
      });

      const duration = Date.now() - startTime;

      return {
        success: failedCount === 0,
        data: {
          changes: results,
          summary: {
            total: changes.length,
            success: successCount,
            failed: failedCount,
            newFiles: results.filter(r => r.isNewFile).length,
            modifiedFiles: results.filter(r => !r.isNewFile && r.success).length,
            backupsCreated: results.filter(r => r.backupPath).length
          }
        },
        metadata: {
          duration
        },
        error: failedCount > 0 ? `${failedCount}个文件应用失败` : undefined
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'applyCodeChanges.error', '代码变更应用失败', {
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to apply code changes: ${error.message}`
      };
    }
  }
};

