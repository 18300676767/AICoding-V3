/**
 * 保存前验证工具
 * 统一处理所有前置任务检查
 */

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { normalizeRelativePath, resolveFilePath, directoryExists, getDirectoryPath, validatePathInWorkspace } from './pathUtils';

export interface FileSaveInfo {
  relativePath: string;
  absolutePath: string;
  dirPath: string;
  content?: string;
  operation: 'create' | 'modify';
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  missingDirs: string[];
  fileInfos: FileSaveInfo[];
}

/**
 * 验证文件保存的前置条件
 */
export async function validateBeforeSave(
  files: Array<{ filePath: string; newText?: string }>,
  workspaceRoot: string
): Promise<ValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const missingDirs: Set<string> = new Set();
  const fileInfos: FileSaveInfo[] = [];

  // 1. 工作区检查
  if (!workspaceRoot) {
    errors.push('未找到工作区根目录');
    return { valid: false, errors, warnings, missingDirs: [], fileInfos: [] };
  }

  if (!fs.existsSync(workspaceRoot)) {
    errors.push(`工作区根目录不存在: ${workspaceRoot}`);
    return { valid: false, errors, warnings, missingDirs: [], fileInfos: [] };
  }

  const workspaceStat = fs.statSync(workspaceRoot);
  if (!workspaceStat.isDirectory()) {
    errors.push(`工作区根目录不是目录: ${workspaceRoot}`);
    return { valid: false, errors, warnings, missingDirs: [], fileInfos: [] };
  }

  // 2. 逐个文件验证
  for (const file of files) {
    const relativePath = normalizeRelativePath(file.filePath);
    const absolutePath = resolveFilePath(relativePath, workspaceRoot);
    const dirPath = getDirectoryPath(absolutePath);

    // 2.1 路径验证
    if (!validatePathInWorkspace(relativePath, workspaceRoot)) {
      errors.push(`路径不在工作区内: ${relativePath}`);
      continue;
    }

    // 2.2 路径合法性检查
    if (relativePath.includes('..')) {
      errors.push(`路径包含非法字符 '..': ${relativePath}`);
      continue;
    }

    // 2.3 检查文件是否存在
    let fileExists = false;
    let isDirectory = false;
    let operation: 'create' | 'modify' = 'create';

    try {
      if (fs.existsSync(absolutePath)) {
        const stat = fs.statSync(absolutePath);
        if (stat.isDirectory()) {
          isDirectory = true;
          errors.push(`路径是目录而不是文件: ${relativePath}`);
          continue;
        } else if (stat.isFile()) {
          fileExists = true;
          operation = 'modify';
          
          // 检查文件权限
          try {
            fs.accessSync(absolutePath, fs.constants.W_OK);
          } catch (permError) {
            errors.push(`文件无写入权限: ${relativePath}`);
            continue;
          }
        }
      } else {
        operation = 'create';
      }
    } catch (statError: any) {
      warnings.push(`无法检查文件状态: ${relativePath}, ${statError.message}`);
    }

    // 2.4 目录检查
    let dirExists = false;
    try {
      if (fs.existsSync(dirPath)) {
        const dirStat = fs.statSync(dirPath);
        if (!dirStat.isDirectory()) {
          errors.push(`父路径不是目录: ${dirPath}`);
          continue;
        }
        dirExists = true;
        
        // 检查目录权限
        try {
          fs.accessSync(dirPath, fs.constants.W_OK);
        } catch (permError) {
          errors.push(`目录无写入权限: ${dirPath}`);
          continue;
        }
      } else {
        // 目录不存在，需要创建
        missingDirs.add(dirPath);
        
        // 检查父目录是否存在
        const parentDir = path.dirname(dirPath);
        if (!fs.existsSync(parentDir)) {
          // 递归检查所有缺失的父目录
          let currentDir = parentDir;
          while (currentDir !== workspaceRoot && currentDir.length > workspaceRoot.length) {
            if (!fs.existsSync(currentDir)) {
              missingDirs.add(currentDir);
            }
            currentDir = path.dirname(currentDir);
          }
        }
      }
    } catch (dirError: any) {
      errors.push(`无法检查目录: ${dirPath}, ${dirError.message}`);
      continue;
    }

    // 2.5 内容验证
    const content = file.newText || '';
    if (operation === 'modify' && content.length === 0) {
      warnings.push(`更新操作但内容为空: ${relativePath}`);
    }

    // 2.6 文件大小检查（可选）
    if (content.length > 10 * 1024 * 1024) { // 10MB
      warnings.push(`文件内容较大 (${(content.length / 1024 / 1024).toFixed(2)}MB): ${relativePath}`);
    }

    // 2.7 路径长度检查（Windows 限制）
    if (absolutePath.length > 260) {
      warnings.push(`文件路径较长 (${absolutePath.length} 字符): ${relativePath}`);
    }

    fileInfos.push({
      relativePath,
      absolutePath,
      dirPath,
      content,
      operation
    });
  }

  // 3. 汇总验证结果
  const result: ValidationResult = {
    valid: errors.length === 0,
    errors,
    warnings,
    missingDirs: Array.from(missingDirs),
    fileInfos
  };

  return result;
}

/**
 * 格式化验证结果为用户友好的消息
 */
export function formatValidationMessage(result: ValidationResult): string {
  let message = '';
  
  if (result.errors.length > 0) {
    message += `❌ 发现 ${result.errors.length} 个错误：\n${result.errors.map(e => `  - ${e}`).join('\n')}\n\n`;
  }
  
  if (result.warnings.length > 0) {
    message += `⚠️ 发现 ${result.warnings.length} 个警告：\n${result.warnings.map(w => `  - ${w}`).join('\n')}\n\n`;
  }
  
  if (result.missingDirs.length > 0) {
    message += `📁 需要创建 ${result.missingDirs.length} 个目录：\n${result.missingDirs.map(d => `  - ${d}`).join('\n')}\n\n`;
  }
  
  const createCount = result.fileInfos.filter(f => f.operation === 'create').length;
  const modifyCount = result.fileInfos.filter(f => f.operation === 'modify').length;
  
  if (createCount > 0) {
    message += `✨ 将创建 ${createCount} 个新文件\n`;
  }
  if (modifyCount > 0) {
    message += `📝 将更新 ${modifyCount} 个现有文件\n`;
  }
  
  return message.trim();
}

