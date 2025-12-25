/**
 * 文件系统操作模块
 * 职责：文件读写、差异预览、原子写入、快照回滚
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../observability/logger';

export interface FileChange {
  op: 'create' | 'modify' | 'delete' | 'mkdirs';
  path: string;
  content?: string;
  patch?: string;
}

export interface PreviewDiffRequest {
  changes: FileChange[];
  diffMode?: 'git' | 'text';
  traceId?: string;
}

export interface PreviewDiffResponse {
  traceId: string;
  preview: Array<{
    path: string;
    status: 'new' | 'modified' | 'deleted';
    diff: string;
  }>;
  conflicts: string[];
}

export interface ApplyDiffRequest {
  changes: FileChange[];
  atomic?: boolean;
  createSnapshot?: boolean;
  traceId?: string;
  workspaceRoot?: string;
}

export interface ApplyDiffResponse {
  traceId: string;
  applied: Array<{
    path: string;
    status: 'created' | 'modified' | 'deleted';
    fullPath?: string; // 后端验证时使用的完整路径
  }>;
  snapshotId?: string;
  conflicts: string[];
  warnings: string[];
}

export interface RollbackRequest {
  snapshotId: string;
  traceId?: string;
}

export interface RollbackResponse {
  traceId: string;
  restored: boolean;
}

// 快照存储（内存，最小可用版本）
const snapshots: Map<string, Map<string, string>> = new Map();

/**
 * 验证路径是否在项目目录内
 */
function validatePath(filePath: string, workspaceRoot: string): boolean {
  const resolvedPath = path.resolve(workspaceRoot, filePath);
  const resolvedRoot = path.resolve(workspaceRoot);
  return resolvedPath.startsWith(resolvedRoot);
}

/**
 * 规范化路径
 */
function normalizePath(filePath: string, workspaceRoot: string): string {
  return path.resolve(workspaceRoot, filePath);
}

/**
 * 预览差异
 */
export async function previewDiff(
  request: PreviewDiffRequest,
  workspaceRoot: string
): Promise<PreviewDiffResponse> {
  const traceId = request.traceId || uuidv4();
  const preview: PreviewDiffResponse['preview'] = [];
  const conflicts: string[] = [];
  
  for (const change of request.changes) {
    // 路径验证
    if (!validatePath(change.path, workspaceRoot)) {
      conflicts.push(`${change.path}: path outside workspace`);
      continue;
    }
    
    const fullPath = normalizePath(change.path, workspaceRoot);
    
    try {
      // 检查文件是否存在
      const exists = await fileExists(fullPath);
      
      if (change.op === 'create') {
        if (exists) {
          conflicts.push(`${change.path}: file already exists`);
        } else {
          preview.push({
            path: change.path,
            status: 'new',
            diff: `--- /dev/null\n+++ b/${change.path}\n+${change.content || ''}`
          });
        }
      } else if (change.op === 'modify') {
        if (!exists) {
          conflicts.push(`${change.path}: file does not exist`);
        } else {
          const currentContent = await fs.readFile(fullPath, 'utf-8');
          const newContent = change.content || currentContent;
          preview.push({
            path: change.path,
            status: 'modified',
            diff: generateSimpleDiff(currentContent, newContent, change.path)
          });
        }
      } else if (change.op === 'delete') {
        if (!exists) {
          conflicts.push(`${change.path}: file does not exist`);
        } else {
          preview.push({
            path: change.path,
            status: 'deleted',
            diff: `--- a/${change.path}\n+++ /dev/null\n`
          });
        }
      }
    } catch (error: any) {
      conflicts.push(`${change.path}: ${error.message}`);
    }
  }
  
  return { traceId, preview, conflicts };
}

/**
 * 应用差异
 */
export async function applyDiff(
  request: ApplyDiffRequest,
  workspaceRoot: string
): Promise<ApplyDiffResponse> {
  const traceId = request.traceId || uuidv4();
  const applied: ApplyDiffResponse['applied'] = [];
  const conflicts: string[] = [];
  const warnings: string[] = [];
  const atomic = request.atomic !== false; // 默认原子操作
  
  // 创建快照
  let snapshotId: string | undefined;
  if (request.createSnapshot) {
    snapshotId = await createSnapshot(workspaceRoot, traceId);
  }
  
  const rollbackPoints: Array<() => Promise<void>> = [];
  
  try {
    for (const change of request.changes) {
      if (!validatePath(change.path, workspaceRoot)) {
        conflicts.push(`${change.path}: path outside workspace`);
        if (atomic) throw new Error(`Atomic operation failed: ${change.path}`);
        continue;
      }
      
      const fullPath = normalizePath(change.path, workspaceRoot);
      
      // 记录路径信息用于调试
      logger.info('local-service', 'fs.applyDiff.path.resolved', '路径已解析', {
        traceId,
        relativePath: change.path,
        workspaceRoot,
        fullPath,
        normalized: path.normalize(fullPath),
        resolved: path.resolve(workspaceRoot, change.path)
      });
      
      try {
        // ========== 第一步：判断是 add 还是 modify ==========
        // 检查文件是否真的存在，重新确认操作类型（仅对 create 和 modify 操作）
        let actualOperation: 'create' | 'modify' | 'delete' | 'mkdirs' = change.op;
        let fileExistsBeforeOp = false;
        
        logger.info('local-service', 'fs.applyDiff.operation.check.start', '开始检查操作类型', {
          traceId,
          relativePath: change.path,
          fullPath,
          requestedOp: change.op
        });
        
        // 只对 create 和 modify 操作进行文件存在性检查
        if (change.op === 'create' || change.op === 'modify') {
          try {
            const existingStat = await fs.stat(fullPath);
            fileExistsBeforeOp = existingStat.isFile();
            logger.debug('local-service', 'fs.applyDiff.operation.file.exists', '文件存在性检查完成', {
              traceId,
              relativePath: change.path,
              fullPath,
              exists: fileExistsBeforeOp,
              isFile: existingStat.isFile(),
              isDirectory: existingStat.isDirectory()
            });
            
            if (fileExistsBeforeOp && change.op === 'create') {
              logger.warn('local-service', 'fs.applyDiff.operation.mismatch', '操作类型不匹配：文件已存在但标记为创建', {
                traceId,
                relativePath: change.path,
                fullPath,
                requestedOp: change.op,
                actualOp: 'modify'
              });
              actualOperation = 'modify';
            } else if (!fileExistsBeforeOp && change.op === 'modify') {
              logger.warn('local-service', 'fs.applyDiff.operation.mismatch', '操作类型不匹配：文件不存在但标记为更新', {
                traceId,
                relativePath: change.path,
                fullPath,
                requestedOp: change.op,
                actualOp: 'create'
              });
              actualOperation = 'create';
            }
          } catch (statError: any) {
            if (statError.code === 'ENOENT') {
              // 文件不存在，确认是创建操作
              fileExistsBeforeOp = false;
              logger.debug('local-service', 'fs.applyDiff.operation.file.not.exists', '文件不存在 (ENOENT)', {
                traceId,
                relativePath: change.path,
                fullPath,
                requestedOp: change.op
              });
              
              if (change.op === 'modify') {
                logger.warn('local-service', 'fs.applyDiff.operation.mismatch', '操作类型不匹配：文件不存在但标记为更新，改为创建', {
                  traceId,
                  relativePath: change.path,
                  fullPath,
                  requestedOp: change.op,
                  actualOp: 'create'
                });
                actualOperation = 'create';
              }
              // 如果 change.op === 'create'，actualOperation 已经是 'create'，无需修改
            } else {
              logger.error('local-service', 'fs.applyDiff.operation.file.stat.failed', '检查文件状态失败', {
                traceId,
                relativePath: change.path,
                fullPath,
                error: statError.message,
                code: statError.code
              });
              throw statError;
            }
          }
          
          logger.info('local-service', 'fs.applyDiff.operation.determined', '操作类型已确定', {
            traceId,
            relativePath: change.path,
            fullPath,
            requestedOp: change.op,
            actualOp: actualOperation,
            fileExists: fileExistsBeforeOp
          });
        } else {
          // 对于 delete 和 mkdirs 操作，直接使用请求的操作类型
          logger.info('local-service', 'fs.applyDiff.operation.determined', '操作类型已确定（非创建/修改操作）', {
            traceId,
            relativePath: change.path,
            fullPath,
            requestedOp: change.op,
            actualOp: actualOperation
          });
        }
        
        // ========== 第二步：根据操作类型执行 ==========
        logger.info('local-service', 'fs.applyDiff.operation.execute.start', '开始执行操作', {
          traceId,
          relativePath: change.path,
          fullPath,
          actualOperation
        });
        
        if (actualOperation === 'create') {
          logger.info('local-service', 'fs.applyDiff.create.start', '开始创建文件', {
            traceId,
            relativePath: change.path,
            fullPath,
            workspaceRoot,
            contentLength: change.content?.length || 0
          });
          
          // ========== 第三步：判断路径是否存在目录缺失，如果缺失就需要创建目录 ==========
          const dirPath = path.dirname(fullPath);
          logger.info('local-service', 'fs.applyDiff.create.mkdir.check', '检查目录是否存在', {
            traceId,
            dirPath,
            fullPath
          });
          
          try {
            // 检查目录是否已存在
            try {
              const dirStat = await fs.stat(dirPath);
              if (!dirStat.isDirectory()) {
                throw new Error(`路径存在但不是目录: ${dirPath}`);
              }
              logger.debug('local-service', 'fs.applyDiff.create.dir.exists', '目录已存在', {
                traceId,
                dirPath
              });
            } catch (statError: any) {
              // 目录不存在，尝试创建
              if (statError.code === 'ENOENT') {
                logger.info('local-service', 'fs.applyDiff.create.dir.creating', '目录不存在，开始创建目录', {
                  traceId,
                  dirPath,
                  error: statError.message,
                  code: statError.code
                });
                
                try {
                  // 使用同步版本确保目录真的被创建（Windows 文件系统有时异步版本不可靠）
                  const fsSync = require('fs');
                  try {
                    // 先尝试同步创建（更可靠）
                    fsSync.mkdirSync(dirPath, { recursive: true });
                    logger.info('local-service', 'fs.applyDiff.create.dir.mkdir.sync.completed', '目录创建命令执行完成（同步）', {
                      traceId,
                      dirPath
                    });
                  } catch (syncError: any) {
                    // 如果同步失败，尝试异步版本
                    logger.warn('local-service', 'fs.applyDiff.create.dir.mkdir.sync.failed', '同步创建失败，尝试异步', {
                      traceId,
                      dirPath,
                      error: syncError.message,
                      code: syncError.code
                    });
                    await fs.mkdir(dirPath, { recursive: true });
                    logger.info('local-service', 'fs.applyDiff.create.dir.mkdir.async.completed', '目录创建命令执行完成（异步）', {
                      traceId,
                      dirPath
                    });
                  }
                  
                  // 等待文件系统同步（Windows 可能需要更长时间）
                  await new Promise(resolve => setTimeout(resolve, 200));
                  
                  // 验证目录是否真的被创建（多次重试）
                  let createdStat: any = null;
                  let verifyAttempts = 0;
                  const maxVerifyAttempts = 5;
                  
                  while (verifyAttempts < maxVerifyAttempts) {
                    try {
                      createdStat = await fs.stat(dirPath);
                      if (createdStat.isDirectory()) {
                        break; // 目录存在且是目录，验证成功
                      } else {
                        throw new Error(`路径存在但不是目录: ${dirPath}`);
                      }
                    } catch (statError: any) {
                      verifyAttempts++;
                      if (verifyAttempts >= maxVerifyAttempts) {
                        throw statError; // 最后一次尝试失败，抛出错误
                      }
                      // 等待后重试
                      await new Promise(resolve => setTimeout(resolve, 100));
                      logger.warn('local-service', 'fs.applyDiff.create.dir.verify.retry', '目录验证失败，重试', {
                        traceId,
                        dirPath,
                        attempt: verifyAttempts,
                        maxAttempts: maxVerifyAttempts,
                        error: statError.message
                      });
                    }
                  }
                  
                  if (!createdStat || !createdStat.isDirectory()) {
                    const errorMsg = `创建的路径不是目录: ${dirPath}`;
                    logger.error('local-service', 'fs.applyDiff.create.dir.verify.type.failed', errorMsg, {
                      traceId,
                      dirPath,
                      isFile: createdStat?.isFile(),
                      isDirectory: createdStat?.isDirectory()
                    });
                    throw new Error(errorMsg);
                  }
                  
                  // 验证目录权限
                  await fs.access(dirPath, fs.constants.W_OK);
                  
                  logger.info('local-service', 'fs.applyDiff.create.dir.created', '目录创建并验证成功', {
                    traceId,
                    dirPath,
                    isDirectory: createdStat.isDirectory(),
                    mode: createdStat.mode,
                    verifyAttempts
                  });
                } catch (mkdirError: any) {
                  // 统一处理所有目录创建和验证错误
                  const errorMsg = mkdirError.message?.includes('验证') 
                    ? `无法创建或验证目录: ${dirPath}, ${mkdirError.message} (code: ${mkdirError.code})`
                    : `目录创建失败: ${dirPath}, ${mkdirError.message} (code: ${mkdirError.code})`;
                  logger.error('local-service', 'fs.applyDiff.create.dir.failed', errorMsg, {
                    traceId,
                    dirPath,
                    error: mkdirError.message,
                    code: mkdirError.code,
                    errno: mkdirError.errno,
                    stack: mkdirError.stack,
                    platform: process.platform
                  });
                  throw new Error(errorMsg);
                }
              } else {
                const errorMsg = `检查目录状态失败: ${dirPath}, ${statError.message} (code: ${statError.code})`;
                logger.error('local-service', 'fs.applyDiff.create.dir.stat.failed', errorMsg, {
                  traceId,
                  dirPath,
                  error: statError.message,
                  code: statError.code,
                  errno: statError.errno
                });
                throw statError;
              }
            }
          } catch (dirError: any) {
            const errorMsg = `目录操作失败: ${dirPath}, ${dirError.message} (code: ${dirError.code})`;
            logger.error('local-service', 'fs.applyDiff.create.dir.failed', errorMsg, {
              traceId,
              dirPath,
              fullPath,
              error: dirError.message,
              code: dirError.code,
              errno: dirError.errno,
              stack: dirError.stack
            });
            throw new Error(errorMsg);
          }
          
          // 在文件写入前再次验证目录（确保目录在写入时仍然存在）
          try {
            const dirStatBeforeWrite = await fs.stat(dirPath);
            if (!dirStatBeforeWrite.isDirectory()) {
              const errorMsg = `目录在写入前消失或不是目录: ${dirPath}`;
              logger.error('local-service', 'fs.applyDiff.create.dir.before.write.failed', errorMsg, {
                traceId,
                dirPath,
                fullPath,
                isDirectory: dirStatBeforeWrite.isDirectory(),
                isFile: dirStatBeforeWrite.isFile()
              });
              throw new Error(errorMsg);
            }
            await fs.access(dirPath, fs.constants.W_OK);
            logger.info('local-service', 'fs.applyDiff.create.dir.before.write.verified', '文件写入前目录验证通过', {
              traceId,
              dirPath,
              fullPath
            });
          } catch (preWriteError: any) {
            const errorMsg = `文件写入前目录验证失败: ${dirPath}, ${preWriteError.message} (code: ${preWriteError.code})`;
            logger.error('local-service', 'fs.applyDiff.create.dir.before.write.verify.failed', errorMsg, {
              traceId,
              dirPath,
              fullPath,
              error: preWriteError.message,
              code: preWriteError.code
            });
            throw new Error(errorMsg);
          }
          
          // ========== 第四步：进行文件创建 ==========
          logger.info('local-service', 'fs.applyDiff.create.write.start', '开始写入文件', {
            traceId,
            fullPath,
            dirPath,
            contentLength: change.content?.length || 0
          });
          
          try {
            await fs.writeFile(fullPath, change.content || '', 'utf-8');
            logger.info('local-service', 'fs.applyDiff.create.write.completed', '文件写入命令执行完成', {
              traceId,
              fullPath,
              contentLength: change.content?.length || 0
            });
          } catch (writeError: any) {
            const errorMsg = `文件写入失败: ${fullPath}, ${writeError.message} (code: ${writeError.code})`;
            logger.error('local-service', 'fs.applyDiff.create.write.failed', errorMsg, {
              traceId,
              fullPath,
              dirPath,
              error: writeError.message,
              code: writeError.code,
              errno: writeError.errno,
              stack: writeError.stack
            });
            throw new Error(errorMsg);
          }
          
          // fs.writeFile 是异步的，但会等待写入完成才返回
          // 如果返回成功，文件应该已经写入磁盘，立即验证
          try {
            // 验证1: 检查文件是否存在
            await fs.access(fullPath);
            
            // 验证2: 获取文件统计信息
            const stats = await fs.stat(fullPath);
            if (!stats.isFile()) {
              throw new Error(`路径存在但不是文件: ${fullPath}`);
            }
            
            // 验证3: 检查文件大小（必须 > 0，除非内容为空）
            if (stats.size === 0 && (change.content || '').length > 0) {
              throw new Error(`文件大小为 0，但预期内容长度 > 0: ${fullPath}`);
            }
            
            // 验证4: 读取文件内容验证
            const readContent = await fs.readFile(fullPath, 'utf-8');
            const expectedContent = change.content || '';
            
            // 验证5: 内容匹配（对于非空文件）
            if (expectedContent.length > 0 && readContent !== expectedContent) {
              logger.warn('local-service', 'fs.applyDiff.create.content.mismatch', '文件内容不匹配', {
                traceId,
                fullPath,
                expectedLength: expectedContent.length,
                actualLength: readContent.length,
                expectedPreview: expectedContent.substring(0, 50),
                actualPreview: readContent.substring(0, 50)
              });
              // 内容不匹配不算致命错误，但记录警告
            }
            
            logger.info('local-service', 'fs.applyDiff.create.success', '文件创建成功', {
              traceId,
              relativePath: change.path,
              fullPath,
              fileSize: stats.size,
              isFile: stats.isFile(),
              contentLength: readContent.length,
              expectedLength: expectedContent.length
            });
            
            // 只有在所有验证都通过后，才添加到 applied 数组
            applied.push({ path: change.path, status: 'created', fullPath });
            rollbackPoints.push(() => fs.unlink(fullPath).catch(() => {}));
            
            logger.info('local-service', 'fs.applyDiff.create.applied', '文件已添加到 applied 数组', {
              traceId,
              relativePath: change.path,
              fullPath,
              appliedCount: applied.length
            });
          } catch (verifyError: any) {
            // 如果 fs.writeFile 返回成功但文件不存在，这是严重错误
            // 可能是路径问题或文件系统问题
            const errorMsg = `文件写入后验证失败: ${fullPath}, ${verifyError.message} (code: ${verifyError.code})`;
            logger.error('local-service', 'fs.applyDiff.create.verify.failed', errorMsg, {
              traceId,
              fullPath,
              dirPath,
              workspaceRoot,
              relativePath: change.path,
              error: verifyError.message,
              code: verifyError.code,
              errno: verifyError.errno,
              stack: verifyError.stack
            });
            throw new Error(errorMsg);
          }
        } else if (actualOperation === 'modify') {
          logger.info('local-service', 'fs.applyDiff.modify.start', '开始更新文件', {
            traceId,
            relativePath: change.path,
            fullPath,
            workspaceRoot,
            contentLength: change.content?.length || 0
          });
          
          // 在读取前再次验证文件是否存在（确保路径正确）
          try {
            const preReadStat = await fs.stat(fullPath);
            if (!preReadStat.isFile()) {
              throw new Error(`路径存在但不是文件: ${fullPath}`);
            }
            logger.info('local-service', 'fs.applyDiff.modify.precheck', '文件预检查通过', {
              traceId,
              fullPath,
              fileSize: preReadStat.size,
              isFile: preReadStat.isFile()
            });
          } catch (preCheckError: any) {
            const errorMsg = `文件预检查失败: ${fullPath}, ${preCheckError.message} (code: ${preCheckError.code})`;
            logger.error('local-service', 'fs.applyDiff.modify.precheck.failed', errorMsg, {
              traceId,
              fullPath,
              workspaceRoot,
              relativePath: change.path,
              error: preCheckError.message,
              code: preCheckError.code
            });
            throw new Error(errorMsg);
          }
          
          try {
            // 读取当前内容
            const currentContent = await fs.readFile(fullPath, 'utf-8');
            rollbackPoints.push(() => fs.writeFile(fullPath, currentContent, 'utf-8'));
            
            // 写入新内容
            const newContent = change.content || currentContent;
            await fs.writeFile(fullPath, newContent, 'utf-8');
            
            logger.info('local-service', 'fs.applyDiff.modify.write.completed', '文件更新命令执行完成', {
              traceId,
              fullPath,
              contentLength: newContent.length
            });
            
            // 验证文件是否真的被更新
            try {
              await fs.access(fullPath);
              const stats = await fs.stat(fullPath);
              if (!stats.isFile()) {
                throw new Error(`路径存在但不是文件: ${fullPath}`);
              }
              
              // 读取文件内容验证
              const readContent = await fs.readFile(fullPath, 'utf-8');
              
              logger.info('local-service', 'fs.applyDiff.modify.success', '文件更新成功', {
                traceId,
                relativePath: change.path,
                fullPath,
                fileSize: stats.size,
                contentLength: readContent.length
              });
              
              applied.push({ path: change.path, status: 'modified', fullPath });
            } catch (fileError: any) {
              const errorMsg = `文件更新后验证失败: ${fullPath}, ${fileError.message} (code: ${fileError.code})`;
              logger.error('local-service', 'fs.applyDiff.modify.verify.failed', errorMsg, {
                traceId,
                fullPath,
                error: fileError.message,
                code: fileError.code
              });
              throw new Error(errorMsg);
            }
          } catch (readError: any) {
            const errorMsg = `读取文件失败: ${fullPath}, ${readError.message} (code: ${readError.code})`;
            logger.error('local-service', 'fs.applyDiff.modify.read.failed', errorMsg, {
              traceId,
              fullPath,
              error: readError.message,
              code: readError.code
            });
            throw new Error(errorMsg);
          }
        } else if (change.op === 'delete') {
          const currentContent = await fs.readFile(fullPath, 'utf-8');
          rollbackPoints.push(() => fs.writeFile(fullPath, currentContent, 'utf-8'));
          await fs.unlink(fullPath);
          applied.push({ path: change.path, status: 'deleted' });
        } else if (change.op === 'mkdirs') {
          await fs.mkdir(fullPath, { recursive: true });
        }
      } catch (error: any) {
        const errorMsg = `文件操作失败: ${change.path}, ${error.message} (完整路径: ${fullPath}, 操作类型: ${change.op})`;
        logger.error('local-service', 'fs.applyDiff.operation.failed', errorMsg, {
          traceId,
          relativePath: change.path,
          fullPath,
          operation: change.op,
          error: error.message,
          code: error.code,
          errno: error.errno,
          stack: error.stack
        });
        
        // 记录错误，但不立即添加到 conflicts（如果是 atomic，会抛出错误）
        conflicts.push(errorMsg);
        
        if (atomic) {
          logger.info('local-service', 'fs.applyDiff.rollback.start', '开始回滚已执行的操作（原子操作）', {
            traceId,
            rollbackPointsCount: rollbackPoints.length,
            relativePath: change.path
          });
          
          // 回滚已执行的操作
          for (const rollback of rollbackPoints.reverse()) {
            try {
              await rollback();
              logger.debug('local-service', 'fs.applyDiff.rollback.item.success', '单个回滚操作成功', {
                traceId,
                relativePath: change.path
              });
            } catch (rollbackError: any) {
              logger.error('local-service', 'fs.applyDiff.rollback.failed', '回滚操作失败', {
                traceId,
                relativePath: change.path,
                error: rollbackError.message,
                code: rollbackError.code
              });
            }
          }
          
          logger.info('local-service', 'fs.applyDiff.rollback.completed', '回滚操作完成', {
            traceId,
            relativePath: change.path,
            rollbackPointsCount: rollbackPoints.length
          });
          
          const atomicErrorMsg = `Atomic operation failed: ${errorMsg}`;
          logger.error('local-service', 'fs.applyDiff.atomic.failed', atomicErrorMsg, {
            traceId,
            relativePath: change.path,
            fullPath,
            appliedCount: applied.length,
            conflictsCount: conflicts.length
          });
          
          // 原子操作失败，必须抛出错误
          throw new Error(atomicErrorMsg);
        } else {
          // 非原子操作，继续处理下一个 change
          logger.warn('local-service', 'fs.applyDiff.operation.continue', '非原子操作，继续处理下一个变更', {
            traceId,
            relativePath: change.path,
            appliedCount: applied.length,
            conflictsCount: conflicts.length
          });
        }
      }
    }
  } catch (error: any) {
    // 外层 catch：捕获原子操作失败或循环中的错误
    logger.error('local-service', 'fs.applyDiff.outer.catch', '外层捕获到错误', {
      traceId,
      error: error.message,
      code: error.code,
      atomic,
      appliedCount: applied.length,
      conflictsCount: conflicts.length,
      stack: error.stack
    });
    
    if (atomic) {
      // 原子操作失败，已回滚，必须抛出错误
      logger.error('local-service', 'fs.applyDiff.atomic.throw', '原子操作失败，抛出错误', {
        traceId,
        error: error.message,
        appliedCount: applied.length,
        conflictsCount: conflicts.length
      });
      throw error;
    } else {
      // 非原子操作，记录错误但继续执行
      logger.warn('local-service', 'fs.applyDiff.nonatomic.continue', '非原子操作，记录错误但继续', {
        traceId,
        error: error.message,
        appliedCount: applied.length,
        conflictsCount: conflicts.length
      });
      if (!conflicts.includes(error.message)) {
        conflicts.push(error.message);
      }
    }
  }
  
  logger.info('local-service', 'fs.applyDiff.completed', 'applyDiff 完成', {
    traceId,
    appliedCount: applied.length,
    conflictsCount: conflicts.length,
    warningsCount: warnings.length,
    snapshotId
  });
  
  return { traceId, applied, snapshotId, conflicts, warnings };
}

/**
 * 回滚
 */
export async function rollback(
  request: RollbackRequest,
  workspaceRoot: string
): Promise<RollbackResponse> {
  const traceId = request.traceId || uuidv4();
  const snapshot = snapshots.get(request.snapshotId);
  
  if (!snapshot) {
    throw new Error(`Snapshot ${request.snapshotId} not found`);
  }
  
  // 恢复文件
  for (const [filePath, content] of snapshot.entries()) {
    const fullPath = normalizePath(filePath, workspaceRoot);
    try {
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, content, 'utf-8');
    } catch (error: any) {
      console.error(`Failed to restore ${filePath}:`, error);
    }
  }
  
  return { traceId, restored: true };
}

/**
 * 创建快照
 */
async function createSnapshot(workspaceRoot: string, traceId: string): Promise<string> {
  const snapshotId = `snap-${Date.now()}-${traceId.substring(0, 8)}`;
  const snapshot = new Map<string, string>();
  
  // 遍历项目文件（简化版，只记录根目录文件）
  try {
    const files = await fs.readdir(workspaceRoot);
    for (const file of files) {
      const fullPath = path.join(workspaceRoot, file);
      try {
        const stat = await fs.stat(fullPath);
        if (stat.isFile()) {
          const content = await fs.readFile(fullPath, 'utf-8');
          snapshot.set(file, content);
        }
      } catch {
        // 忽略无法读取的文件
      }
    }
  } catch {
    // 忽略错误
  }
  
  snapshots.set(snapshotId, snapshot);
  return snapshotId;
}

/**
 * 检查文件是否存在
 */
async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * 生成简单差异（包含原始代码和修改后代码的对比）
 * 使用简单的行对比算法，生成包含 - 和 + 行的标准 diff 格式
 */
function generateSimpleDiff(oldContent: string, newContent: string, filePath: string): string {
  const oldLines = oldContent.split('\n');
  const newLines = newContent.split('\n');
  
  let diff = `--- a/${filePath}\n+++ b/${filePath}\n`;
  
  // 如果内容相同，返回空 diff
  if (oldContent === newContent) {
    return diff;
  }
  
  // 使用简单的 LCS (Longest Common Subsequence) 算法生成 diff
  const diffLines: string[] = [];
  let oldIndex = 0;
  let newIndex = 0;
  
  // 计算最长公共子序列
  const lcs = computeLCS(oldLines, newLines);
  let lcsIndex = 0;
  
  // 生成 diff 行
  while (oldIndex < oldLines.length || newIndex < newLines.length) {
    // 如果当前行在 LCS 中，保留为上下文
    if (lcsIndex < lcs.length && 
        oldIndex < oldLines.length && 
        oldLines[oldIndex] === lcs[lcsIndex] &&
        newIndex < newLines.length &&
        newLines[newIndex] === lcs[lcsIndex]) {
      diffLines.push(` ${oldLines[oldIndex]}`);
      oldIndex++;
      newIndex++;
      lcsIndex++;
    } else {
      // 需要删除的行（在 oldLines 中但不在 LCS 中）
      if (oldIndex < oldLines.length && 
          (lcsIndex >= lcs.length || oldLines[oldIndex] !== lcs[lcsIndex])) {
        diffLines.push(`-${oldLines[oldIndex]}`);
        oldIndex++;
      }
      // 需要添加的行（在 newLines 中但不在 LCS 中）
      if (newIndex < newLines.length && 
          (lcsIndex >= lcs.length || newLines[newIndex] !== lcs[lcsIndex])) {
        diffLines.push(`+${newLines[newIndex]}`);
        newIndex++;
      }
    }
  }
  
  // 如果没有任何 diff 行，说明内容相同
  if (diffLines.length === 0) {
    return diff;
  }
  
  // 计算 hunk 信息
  const oldStart = 1;
  const oldCount = oldLines.length;
  const newStart = 1;
  const newCount = newLines.length;
  
  diff += `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@\n`;
  diff += diffLines.join('\n');
  
  return diff;
}

/**
 * 计算最长公共子序列（LCS）
 * 用于 diff 算法
 */
function computeLCS(oldLines: string[], newLines: string[]): string[] {
  const m = oldLines.length;
  const n = newLines.length;
  
  // 动态规划表
  const dp: number[][] = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));
  
  // 填充 DP 表
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (oldLines[i - 1] === newLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }
  
  // 回溯构建 LCS
  const lcs: string[] = [];
  let i = m;
  let j = n;
  
  while (i > 0 && j > 0) {
    if (oldLines[i - 1] === newLines[j - 1]) {
      lcs.unshift(oldLines[i - 1]);
      i--;
      j--;
    } else if (dp[i - 1][j] > dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  
  return lcs;
}

