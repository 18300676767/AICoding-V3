/**
 * 命令执行器模块
 * 职责：执行本地命令，提供超时、并发控制、流式输出
 */

import { spawn } from 'child_process';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../observability/logger';

export interface ExecRequest {
  cmd: string;
  args: string[];
  cwd?: string;
  env?: Record<string, string>;
  timeoutMs?: number;
  confirm?: boolean;
  stream?: boolean;
  traceId?: string;
}

export interface ExecResponse {
  traceId: string;
  pid: number;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  truncated: boolean;
  logPath?: string;
}

export interface ExecError {
  traceId: string;
  code: string;
  message: string;
  details?: Record<string, any>;
}

// 并发控制
const MAX_CONCURRENT = 2;
let currentRunning = 0;
const queue: Array<() => void> = [];

// 高危命令列表（需要 confirm=true）
const DANGEROUS_COMMANDS = [
  'rm', 'del', 'format', 'shutdown',
  'git push --force', 'git reset --hard'
];

/**
 * 检查是否为高危命令
 */
function isDangerousCommand(cmd: string, args: string[]): boolean {
  const fullCmd = `${cmd} ${args.join(' ')}`;
  return DANGEROUS_COMMANDS.some(dangerous => 
    fullCmd.includes(dangerous) || 
    (cmd === 'git' && args.includes('push') && args.includes('--force'))
  );
}

/**
 * 验证路径是否在项目目录内
 */
function validateCwd(cwd: string, workspaceRoot: string): boolean {
  const path = require('path');
  const resolvedCwd = path.resolve(workspaceRoot, cwd);
  const resolvedRoot = path.resolve(workspaceRoot);
  return resolvedCwd.startsWith(resolvedRoot);
}

/**
 * 执行命令（同步版本，最小可用）
 */
export async function executeCommand(
  request: ExecRequest,
  workspaceRoot: string
): Promise<ExecResponse> {
  const traceId = request.traceId || uuidv4();
  const startedAt = new Date().toISOString();
  
  // 1. 参数验证
  if (!request.cmd) {
    throw createError(traceId, 'BadRequest', 'cmd is required');
  }
  
  // 2. 高危命令检查
  if (isDangerousCommand(request.cmd, request.args || []) && !request.confirm) {
    throw createError(traceId, 'Forbidden', 'dangerous command requires confirm=true');
  }
  
  // 3. 路径验证
  const cwd = request.cwd || './';
  if (!validateCwd(cwd, workspaceRoot)) {
    throw createError(traceId, 'Forbidden', 'cwd must be within workspace root');
  }
  
  // 4. 并发控制
  await waitForSlot();
  
  try {
    // 5. 执行命令
    const resolvedCwd = require('path').resolve(workspaceRoot, cwd);
    const timeoutMs = request.timeoutMs || 300000; // 默认5分钟
    
    logger.info('local-service.executor', 'exec.start', `执行命令: ${request.cmd} ${(request.args || []).join(' ')}`, {
      cmd: request.cmd,
      args: request.args,
      cwd: resolvedCwd
    }, traceId);
    
    const result = await executeWithTimeout(
      request.cmd,
      request.args || [],
      resolvedCwd,
      request.env || {},
      timeoutMs,
      traceId,
      startedAt
    );
    
    logger.info('local-service.executor', 'exec.end', `命令执行完成: 退出码 ${result.exitCode}`, {
      exitCode: result.exitCode,
      durationMs: result.durationMs
    }, traceId);
    
    return result;
  } catch (error: any) {
    logger.error('local-service.executor', 'exec.error', error.message || 'Unknown error', {
      cmd: request.cmd,
      code: error.code
    }, traceId);
    throw error;
  } finally {
    releaseSlot();
  }
}

/**
 * Windows shell 内置命令列表
 */
const WINDOWS_SHELL_COMMANDS = [
  'dir', 'cd', 'copy', 'move', 'del', 'rd', 'md', 'type', 'echo',
  'set', 'cls', 'date', 'time', 'ver', 'vol', 'path', 'prompt',
  'help', 'exit', 'pause', 'rem', 'if', 'for', 'goto', 'call'
];

/**
 * 检测是否为 Windows shell 内置命令
 */
function isWindowsShellCommand(cmd: string): boolean {
  return process.platform === 'win32' && WINDOWS_SHELL_COMMANDS.includes(cmd.toLowerCase());
}

/**
 * 执行命令（带超时）
 */
async function executeWithTimeout(
  cmd: string,
  args: string[],
  cwd: string,
  env: Record<string, string>,
  timeoutMs: number,
  traceId: string,
  startedAt: string
): Promise<ExecResponse> {
  return new Promise((resolve, reject) => {
    // 如果是 Windows shell 内置命令，需要通过 cmd.exe 执行
    let actualCmd = cmd;
    let actualArgs = args;
    let useShell = false;
    
    // 检查参数中是否包含需要 shell 展开的内容（如环境变量 %VAR%）
    const needsShellExpansion = args.some(arg => 
      typeof arg === 'string' && (arg.includes('%') || arg.includes('$'))
    );
    
    if (isWindowsShellCommand(cmd) || needsShellExpansion) {
      // Windows: 使用 cmd.exe /c 执行 shell 命令
      // 将命令和参数组合成完整的命令字符串
      const fullCommand = [cmd, ...args].join(' ');
      actualCmd = process.env.COMSPEC || 'cmd.exe';
      actualArgs = ['/c', fullCommand];
      useShell = false; // 仍然使用 spawn，但通过 cmd.exe 执行
    } else if (process.platform === 'win32' && !cmd.includes('/') && !cmd.includes('\\')) {
      // Windows 上，如果命令不包含路径，可能需要通过 shell 执行
      // 但对于可执行文件，先尝试直接执行
      useShell = false;
    }
    
    const childProcess = spawn(actualCmd, actualArgs, {
      cwd,
      env: { ...process.env, ...env },
      shell: useShell
    });
    
    let stdout = '';
    let stderr = '';
    const maxOutputSize = 10000; // 最大输出10KB
    
    // 收集输出
    childProcess.stdout?.on('data', (data: Buffer) => {
      const chunk = data.toString();
      if (stdout.length + chunk.length < maxOutputSize) {
        stdout += chunk;
      }
    });
    
    childProcess.stderr?.on('data', (data: Buffer) => {
      const chunk = data.toString();
      if (stderr.length + chunk.length < maxOutputSize) {
        stderr += chunk;
      }
    });
    
    // 超时控制
    const timeout = setTimeout(() => {
      childProcess.kill();
      reject(createError(traceId, 'Timeout', `killed after ${timeoutMs}ms`));
    }, timeoutMs);
    
    // 进程结束
    childProcess.on('close', (exitCode: number | null) => {
      clearTimeout(timeout);
      const endedAt = new Date().toISOString();
      const durationMs = new Date(endedAt).getTime() - new Date(startedAt).getTime();
      
      resolve({
        traceId,
        pid: childProcess.pid || 0,
        exitCode: exitCode || 0,
        stdout: stdout.substring(0, maxOutputSize),
        stderr: stderr.substring(0, maxOutputSize),
        startedAt,
        endedAt,
        durationMs,
        truncated: stdout.length >= maxOutputSize || stderr.length >= maxOutputSize
      });
    });
    
    childProcess.on('error', (error: Error) => {
      clearTimeout(timeout);
      reject(createError(traceId, 'InternalError', error.message));
    });
  });
}

/**
 * 等待执行槽位
 */
function waitForSlot(): Promise<void> {
  return new Promise((resolve) => {
    if (currentRunning < MAX_CONCURRENT) {
      currentRunning++;
      resolve();
    } else {
      queue.push(() => {
        currentRunning++;
        resolve();
      });
    }
  });
}

/**
 * 释放执行槽位
 */
function releaseSlot(): void {
  currentRunning--;
  if (queue.length > 0) {
    const next = queue.shift();
    if (next) next();
  }
}

/**
 * 创建错误响应
 */
function createError(traceId: string, code: string, message: string): ExecError {
  return { traceId, code, message };
}

