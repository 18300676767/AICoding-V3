/**
 * 工具权限管理器
 */

import { Permission, ToolContext } from './types';
import * as path from 'path';

/**
 * 检查权限
 */
export function checkPermission(
  permission: Permission,
  params: Record<string, any>,
  context: ToolContext
): { allowed: boolean; reason?: string } {
  // 检查资源模式匹配
  const resourceMatch = matchResource(permission.resource, params, context);
  if (!resourceMatch) {
    return { allowed: false, reason: `Resource does not match pattern: ${permission.resource}` };
  }

  // 检查条件函数（如果有）
  if (permission.condition && !permission.condition(params)) {
    return { allowed: false, reason: 'Permission condition not met' };
  }

  return { allowed: true };
}

/**
 * 检查多个权限（需要全部通过）
 */
export function checkPermissions(
  permissions: Permission[],
  params: Record<string, any>,
  context: ToolContext
): { allowed: boolean; reason?: string } {
  for (const permission of permissions) {
    const result = checkPermission(permission, params, context);
    if (!result.allowed) {
      return result;
    }
  }
  return { allowed: true };
}

/**
 * 匹配资源模式
 */
function matchResource(
  pattern: string,
  params: Record<string, any>,
  context: ToolContext
): boolean {
  // 处理不同类型的资源模式
  const [resourceType, resourcePattern] = pattern.split(':');
  
  // 处理 command:** 模式
  if (resourceType === 'command') {
    // 对于命令资源，检查是否有 command 参数
    if (params.command) {
      // command:** 匹配所有命令
      if (resourcePattern === '**') {
        return true;
      }
      // 其他命令模式可以在这里扩展
      return true;
    }
    return false;
  }
  
  // 处理 file:** 模式
  if (resourceType === 'file') {
    // 如果模式是 file:**，直接允许所有文件操作
    if (resourcePattern === '**') {
      return true;
    }
    
    // 提取资源路径（从多个可能的参数名中获取）
    let resourcePath = params.filePath || params.path || params.sourcePath || 
                       params.targetPath || params.filePattern || '';
    
    // 如果没有文件路径参数，返回 false（除非是全局模式，但上面已经处理了）
    if (!resourcePath) {
      return false;
    }
    
    // 如果 filePattern 是通配符模式（如 **/*.ts），直接允许
    if (resourcePath.includes('**') || resourcePath.includes('*')) {
      return true;
    }
    
    // 转换为绝对路径（相对于工作区根目录）
    const absolutePath = path.resolve(context.workspaceRoot, resourcePath);
    const workspaceRoot = path.resolve(context.workspaceRoot);

    // 确保路径在工作区内
    if (!absolutePath.startsWith(workspaceRoot)) {
      return false;
    }

    // 转换为相对路径（统一使用正斜杠）
    const relativePath = path.relative(workspaceRoot, absolutePath).replace(/\\/g, '/');

    // 将模式转换为正则表达式
    const regexPattern = resourcePattern
      .replace(/\*\*/g, '.*')      // ** 匹配任意路径
      .replace(/\*/g, '[^/]*')     // * 匹配单级路径
      .replace(/\./g, '\\.');      // 转义点号

    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(relativePath);
  }
  
  // 其他资源类型（如 vector:**）
  if (resourcePattern === '**') {
    return true; // 通配符匹配所有
  }
  
  return false;
}

/**
 * 检查文件路径是否在工作区内
 */
export function validateWorkspacePath(
  filePath: string,
  workspaceRoot: string
): { valid: boolean; reason?: string } {
  try {
    const absolutePath = path.resolve(workspaceRoot, filePath);
    const resolvedRoot = path.resolve(workspaceRoot);

    if (!absolutePath.startsWith(resolvedRoot)) {
      return {
        valid: false,
        reason: `Path '${filePath}' is outside workspace root`
      };
    }

    return { valid: true };
  } catch (error: any) {
    return {
      valid: false,
      reason: `Invalid path: ${error.message}`
    };
  }
}

