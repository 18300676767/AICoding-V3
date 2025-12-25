/**
 * 工具注册表实现
 */

import { ToolDefinition, ToolRegistry } from './types';

/**
 * 工具注册表实现类
 */
export class ToolRegistryImpl implements ToolRegistry {
  private tools: Map<string, ToolDefinition> = new Map();

  /**
   * 注册工具
   */
  register(tool: ToolDefinition): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool '${tool.name}' is already registered`);
    }
    this.tools.set(tool.name, tool);
  }

  /**
   * 获取工具定义
   */
  get(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  /**
   * 获取所有工具定义
   */
  getAll(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }

  /**
   * 获取暴露给 LLM 的工具定义（用于 Function Calling）
   * 只返回 exposedToLLM !== false 的工具
   */
  getExposedTools(): ToolDefinition[] {
    return Array.from(this.tools.values()).filter(
      tool => tool.exposedToLLM !== false  // 默认暴露，除非明确设置为 false
    );
  }

  /**
   * 检查工具是否存在
   */
  has(name: string): boolean {
    return this.tools.has(name);
  }

  /**
   * 取消注册工具
   */
  unregister(name: string): boolean {
    return this.tools.delete(name);
  }

  /**
   * 清空所有工具
   */
  clear(): void {
    this.tools.clear();
  }

  /**
   * 获取工具数量
   */
  size(): number {
    return this.tools.size;
  }
}

/**
 * 全局工具注册表实例
 */
export const toolRegistry = new ToolRegistryImpl();

