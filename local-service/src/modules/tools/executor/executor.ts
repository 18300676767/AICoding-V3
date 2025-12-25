/**
 * 工具执行器实现
 */

import { ToolExecutor, ToolDefinition, ToolContext, ToolResult } from '../types';
import { toolRegistry } from '../registry';
import { validateToolParameters } from '../validators';
import { checkPermissions } from '../permissions';

/**
 * 工具执行器实现类
 */
export class ToolExecutorImpl implements ToolExecutor {
  /**
   * 执行工具
   */
  async execute(
    toolName: string,
    params: Record<string, any>,
    context: ToolContext
  ): Promise<ToolResult> {
    // 获取工具定义
    const tool = toolRegistry.get(toolName);
    if (!tool) {
      return {
        success: false,
        error: `Tool '${toolName}' not found`
      };
    }

    // 验证参数
    const validation = validateToolParameters(tool, params);
    if (!validation.valid) {
      return {
        success: false,
        error: `Invalid parameters: ${validation.errors.join('; ')}`
      };
    }

    // 检查权限
    if (tool.permissions && tool.permissions.length > 0) {
      const permissionCheck = checkPermissions(tool.permissions, params, context);
      if (!permissionCheck.allowed) {
        return {
          success: false,
          error: `Permission denied: ${permissionCheck.reason}`
        };
      }
    }

    // 执行工具
    try {
      const result = await tool.handler(params, context);
      return result;
    } catch (error: any) {
      return {
        success: false,
        error: `Tool execution failed: ${error.message}`
      };
    }
  }

  /**
   * 批量执行工具
   */
  async executeBatch(
    calls: Array<{ toolName: string; params: Record<string, any> }>,
    context: ToolContext
  ): Promise<ToolResult[]> {
    const results = await Promise.all(
      calls.map(call => this.execute(call.toolName, call.params, context))
    );
    return results;
  }
}

/**
 * 全局工具执行器实例
 */
export const toolExecutor = new ToolExecutorImpl();

