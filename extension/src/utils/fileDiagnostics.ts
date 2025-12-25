/**
 * 文件操作诊断工具
 * 自动诊断文件创建/更新失败的原因
 */

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { resolveFilePath, normalizeRelativePath } from './pathUtils';

export interface DiagnosticResult {
  success: boolean;
  fileExists: boolean;
  issues: string[];
  suggestions: string[];
  details: {
    relativePath: string;
    resolvedPath: string;
    workspaceRoot: string;
    backendPath?: string;
    pathMatch: boolean;
    fileStats?: fs.Stats;
    permissions?: {
      readable: boolean;
      writable: boolean;
      executable: boolean;
    };
  };
}

/**
 * 诊断文件操作失败的原因
 */
export async function diagnoseFileOperation(
  relativePath: string,
  workspaceRoot: string,
  backendResponse?: {
    applied?: Array<{ path: string; status: string }>;
    conflicts?: string[];
    warnings?: string[];
  }
): Promise<DiagnosticResult> {
  const issues: string[] = [];
  const suggestions: string[] = [];
  
  // 1. 路径解析
  const normalizedPath = normalizeRelativePath(relativePath);
  const resolvedPath = resolveFilePath(normalizedPath, workspaceRoot);
  
  // 2. 检查后端响应
  let backendPath: string | undefined;
  let pathMatch = false;
  
  if (backendResponse?.applied) {
    const appliedFile = backendResponse.applied.find(f => {
      const fNormalized = normalizeRelativePath(f.path);
      return fNormalized === normalizedPath || f.path === relativePath || f.path === normalizedPath;
    });
    if (appliedFile) {
      // 后端使用的路径（尝试多种解析方式）
      const backendPath1 = path.resolve(workspaceRoot, appliedFile.path);
      const backendPath2 = path.resolve(workspaceRoot, normalizeRelativePath(appliedFile.path));
      backendPath = backendPath1;
      pathMatch = path.normalize(backendPath1) === path.normalize(resolvedPath) || 
                  path.normalize(backendPath2) === path.normalize(resolvedPath);
      
      if (!pathMatch) {
        issues.push(`路径可能不一致：前端解析路径 ${resolvedPath}，后端可能使用 ${backendPath1} 或 ${backendPath2}`);
        suggestions.push('检查路径规范化逻辑，确保前后端使用相同的路径解析方式');
        
        // 检查后端路径是否存在
        try {
          if (fs.existsSync(backendPath1)) {
            issues.push(`文件存在于后端路径：${backendPath1}`);
            suggestions.push(`文件可能被创建在不同的路径，检查路径解析逻辑`);
          } else if (fs.existsSync(backendPath2)) {
            issues.push(`文件存在于后端路径（规范化后）：${backendPath2}`);
            suggestions.push(`文件可能被创建在不同的路径，检查路径规范化逻辑`);
          }
        } catch (e) {
          // 忽略
        }
      }
    } else {
      issues.push('后端响应中未找到该文件（可能已被移除到 conflicts）');
      if (backendResponse.conflicts && backendResponse.conflicts.length > 0) {
        issues.push(`后端冲突信息：${backendResponse.conflicts.join('; ')}`);
      }
      if (backendResponse.warnings && backendResponse.warnings.length > 0) {
        issues.push(`后端警告信息：${backendResponse.warnings.join('; ')}`);
      }
    }
  }
  
  // 3. 检查文件是否存在
  let fileExists = false;
  let fileStats: fs.Stats | undefined;
  
  try {
    fileExists = fs.existsSync(resolvedPath);
    if (fileExists) {
      fileStats = fs.statSync(resolvedPath);
      if (!fileStats.isFile()) {
        issues.push(`路径存在但不是文件：${resolvedPath}`);
        suggestions.push('检查路径是否正确，可能是目录而不是文件');
      }
    }
  } catch (statError: any) {
    issues.push(`无法检查文件状态：${statError.message}`);
  }
  
  // 如果后端路径不同，也检查后端路径
  if (backendPath && !pathMatch && backendPath !== resolvedPath) {
    try {
      const backendExists = fs.existsSync(backendPath);
      if (backendExists) {
        issues.push(`文件存在于后端路径：${backendPath}，但前端路径：${resolvedPath}`);
        suggestions.push('文件可能被创建在不同的路径，检查路径解析逻辑');
      }
    } catch (e) {
      // 忽略
    }
  }
  
  // 4. 检查目录是否存在
  const dirPath = path.dirname(resolvedPath);
  let dirExists = false;
  try {
    dirExists = fs.existsSync(dirPath);
    if (!dirExists) {
      issues.push(`父目录不存在：${dirPath}`);
      suggestions.push('目录可能未被创建，检查目录创建逻辑');
    } else {
      const dirStat = fs.statSync(dirPath);
      if (!dirStat.isDirectory()) {
        issues.push(`父路径不是目录：${dirPath}`);
      }
    }
  } catch (dirError: any) {
    issues.push(`无法检查目录状态：${dirError.message}`);
  }
  
  // 5. 检查权限
  let permissions: { readable: boolean; writable: boolean; executable: boolean } | undefined;
  if (fileExists && fileStats) {
    try {
      fs.accessSync(resolvedPath, fs.constants.R_OK);
      permissions = {
        readable: true,
        writable: false,
        executable: false
      };
      try {
        fs.accessSync(resolvedPath, fs.constants.W_OK);
        permissions.writable = true;
      } catch {
        issues.push(`文件无写入权限：${resolvedPath}`);
        suggestions.push('检查文件权限，可能需要管理员权限');
      }
    } catch (permError: any) {
      issues.push(`文件无读取权限：${resolvedPath}`);
      permissions = {
        readable: false,
        writable: false,
        executable: false
      };
    }
  }
  
  // 6. 检查工作区根目录
  if (!fs.existsSync(workspaceRoot)) {
    issues.push(`工作区根目录不存在：${workspaceRoot}`);
    suggestions.push('检查工作区配置是否正确');
  } else {
    try {
      const rootStat = fs.statSync(workspaceRoot);
      if (!rootStat.isDirectory()) {
        issues.push(`工作区根路径不是目录：${workspaceRoot}`);
      }
    } catch (rootError: any) {
      issues.push(`无法检查工作区根目录：${rootError.message}`);
    }
  }
  
  // 7. 检查路径长度（Windows 限制）
  if (process.platform === 'win32' && resolvedPath.length > 260) {
    issues.push(`路径长度超过 Windows 限制（260字符）：${resolvedPath.length} 字符`);
    suggestions.push('考虑缩短路径或启用长路径支持');
  }
  
  // 8. 检查特殊字符（只检查文件名部分，不包括路径分隔符和驱动器号）
  const fileName = path.basename(resolvedPath);
  const invalidChars = /[<>:"|?*]/.exec(fileName);
  if (invalidChars) {
    issues.push(`文件名包含无效字符：${invalidChars[0]}`);
    suggestions.push('移除文件名中的无效字符');
  }
  
  // 检查文件名是否为空或只包含点
  if (fileName === '' || fileName === '.' || fileName === '..') {
    issues.push(`文件名无效：${fileName}`);
    suggestions.push('文件名不能为空、单个点或双点');
  }
  
  // 9. 尝试读取文件内容（如果存在）
  if (fileExists && fileStats && fileStats.isFile()) {
    try {
      const content = fs.readFileSync(resolvedPath, 'utf-8');
      if (content.length === 0 && fileStats.size > 0) {
        issues.push('文件存在但内容为空，可能写入失败');
      }
    } catch (readError: any) {
      issues.push(`无法读取文件内容：${readError.message}`);
    }
  }
  
  // 10. 检查是否有其他同名文件（大小写不同）
  if (!fileExists && dirExists) {
    try {
      const dirFiles = fs.readdirSync(dirPath);
      const fileName = path.basename(resolvedPath);
      const caseInsensitiveMatch = dirFiles.find(f => f.toLowerCase() === fileName.toLowerCase() && f !== fileName);
      if (caseInsensitiveMatch) {
        issues.push(`存在大小写不同的同名文件：${caseInsensitiveMatch}`);
        suggestions.push('Windows 文件系统大小写不敏感，检查文件名大小写');
      }
    } catch (readdirError) {
      // 忽略
    }
  }
  
  // 汇总诊断结果
  const success = fileExists && (fileStats?.isFile() ?? false) && issues.length === 0;
  
  if (!success && issues.length === 0) {
    issues.push('文件不存在，但未发现明显问题');
    suggestions.push('检查后端日志，确认文件是否真的被创建');
    suggestions.push('检查文件系统是否有延迟，尝试等待更长时间');
    suggestions.push('检查后端返回的 applied 数组，确认文件是否在列表中');
  }
  
  // 如果后端返回成功但文件不存在，添加特殊诊断
  if (!fileExists && backendResponse?.applied && backendResponse.applied.length > 0) {
    const appliedFile = backendResponse.applied.find(f => f.path === relativePath || f.path === normalizedPath);
    if (appliedFile) {
      issues.push(`后端报告文件已创建（状态：${appliedFile.status}），但前端验证时文件不存在`);
      suggestions.push('检查后端日志中的文件创建和验证步骤');
      suggestions.push('检查路径解析是否一致（前端 vs 后端）');
      suggestions.push('检查文件是否被创建在其他位置（权限问题或路径错误）');
      suggestions.push('检查是否有防病毒软件或安全软件阻止了文件创建');
    }
  }
  
  return {
    success,
    fileExists: fileExists && (fileStats?.isFile() ?? false),
    issues,
    suggestions,
    details: {
      relativePath,
      resolvedPath,
      workspaceRoot,
      backendPath,
      pathMatch,
      fileStats,
      permissions
    }
  };
}

/**
 * 格式化诊断结果为用户友好的消息
 */
export function formatDiagnosticResult(result: DiagnosticResult): string {
  let message = `\n📋 文件诊断报告：${result.details.relativePath}\n`;
  message += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;
  
  message += `📁 路径信息：\n`;
  message += `  相对路径：${result.details.relativePath}\n`;
  message += `  解析路径：${result.details.resolvedPath}\n`;
  if (result.details.backendPath) {
    message += `  后端路径：${result.details.backendPath}\n`;
    message += `  路径匹配：${result.details.pathMatch ? '✅' : '❌'}\n`;
  }
  message += `  工作区：${result.details.workspaceRoot}\n\n`;
  
  message += `📊 文件状态：\n`;
  message += `  文件存在：${result.fileExists ? '✅' : '❌'}\n`;
  if (result.details.fileStats) {
    message += `  文件大小：${result.details.fileStats.size} bytes\n`;
    message += `  修改时间：${result.details.fileStats.mtime.toLocaleString()}\n`;
  }
  if (result.details.permissions) {
    message += `  权限：读=${result.details.permissions.readable ? '✅' : '❌'} 写=${result.details.permissions.writable ? '✅' : '❌'}\n`;
  }
  message += `\n`;
  
  if (result.issues.length > 0) {
    message += `⚠️ 发现的问题：\n`;
    result.issues.forEach((issue, index) => {
      message += `  ${index + 1}. ${issue}\n`;
    });
    message += `\n`;
  }
  
  if (result.suggestions.length > 0) {
    message += `💡 建议：\n`;
    result.suggestions.forEach((suggestion, index) => {
      message += `  ${index + 1}. ${suggestion}\n`;
    });
    message += `\n`;
  }
  
  message += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  message += `诊断结果：${result.success ? '✅ 成功' : '❌ 失败'}\n`;
  
  return message;
}

