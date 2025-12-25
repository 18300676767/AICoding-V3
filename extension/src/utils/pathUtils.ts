/**
 * 路径工具函数
 * 统一前后端路径处理逻辑
 */

import * as path from 'path';
import * as fs from 'fs';

/**
 * 规范化相对路径（去除前导斜杠和反斜杠）
 */
export function normalizeRelativePath(filePath: string): string {
  return filePath.replace(/^[\\/]+/, '');
}

/**
 * 将相对路径转换为绝对路径
 * 使用与后端一致的 path.resolve 逻辑
 */
export function resolveFilePath(relativePath: string, workspaceRoot: string): string {
  const normalized = normalizeRelativePath(relativePath);
  return path.resolve(workspaceRoot, normalized);
}

/**
 * 验证路径是否在工作区内
 */
export function validatePathInWorkspace(filePath: string, workspaceRoot: string): boolean {
  const resolvedPath = path.resolve(workspaceRoot, filePath);
  const resolvedRoot = path.resolve(workspaceRoot);
  return resolvedPath.startsWith(resolvedRoot);
}

/**
 * 从绝对路径获取相对路径
 */
export function getRelativePath(absolutePath: string, workspaceRoot: string): string {
  const resolvedPath = path.resolve(absolutePath);
  const resolvedRoot = path.resolve(workspaceRoot);
  
  if (!resolvedPath.startsWith(resolvedRoot)) {
    return absolutePath; // 如果不在工作区内，返回原路径
  }
  
  let relative = resolvedPath.slice(resolvedRoot.length);
  relative = relative.replace(/^[\\/]+/, ''); // 去除前导分隔符
  return relative;
}

/**
 * 检查目录是否存在
 */
export function directoryExists(dirPath: string): boolean {
  try {
    const stat = fs.statSync(dirPath);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

/**
 * 获取文件所在的目录路径
 */
export function getDirectoryPath(filePath: string): string {
  return path.dirname(filePath);
}

/**
 * 检查文件路径所需的所有父目录是否存在
 * 返回不存在的目录列表
 */
export function checkMissingDirectories(filePath: string, workspaceRoot: string): string[] {
  const fullPath = resolveFilePath(filePath, workspaceRoot);
  const dirPath = getDirectoryPath(fullPath);
  const missingDirs: string[] = [];
  
  // 从根目录开始检查每一级目录
  const parts = dirPath.split(path.sep);
  let currentPath = parts[0]; // 从盘符或根目录开始
  
  for (let i = 1; i < parts.length; i++) {
    currentPath = path.join(currentPath, parts[i]);
    if (!directoryExists(currentPath)) {
      missingDirs.push(currentPath);
    }
  }
  
  return missingDirs;
}

