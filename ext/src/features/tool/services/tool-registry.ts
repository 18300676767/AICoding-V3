/**
 * 工具注册表
 * 
 * 管理工具的注册、发现和元数据
 */

import { ModuleContext } from '../../../core/types';

/**
 * 工具类别
 */
export enum ToolCategory {
  FILE = 'file',
  CODE = 'code',
  BUILD = 'build',
  TEST = 'test',
  DEPLOY = 'deploy',
  OTHER = 'other',
}

/**
 * 工具架构类型
 */
export enum ToolArchitecture {
  LOCAL = 'local',
  REMOTE = 'remote',
  HYBRID = 'hybrid',
}

/**
 * 工具定义
 */
export interface ToolDefinition {
  /** 工具名称 */
  name: string;
  
  /** 工具描述 */
  description: string;
  
  /** 工具类别 */
  category: ToolCategory;
  
  /** 工具架构类型 */
  architecture: ToolArchitecture;
  
  /** 工具参数定义（JSON Schema） */
  parameters: Record<string, any>;
  
  /** 工具处理函数（可选，用于本地工具） */
  handler?: (params: Record<string, any>) => Promise<any>;
  
  /** 工具版本 */
  version?: string;
  
  /** 工具作者 */
  author?: string;
  
  /** 工具标签 */
  tags?: string[];
}

/**
 * 工具注册表类
 */
export class ToolRegistry {
  private tools: Map<string, ToolDefinition> = new Map();
  private context: ModuleContext;

  constructor(context: ModuleContext) {
    this.context = context;
  }

  /**
   * 注册工具
   * @param tool 工具定义
   */
  register(tool: ToolDefinition): void {
    if (this.tools.has(tool.name)) {
      console.warn(`[ToolRegistry] Tool "${tool.name}" already registered, overwriting`);
    }

    // 验证工具定义
    this.validateTool(tool);

    this.tools.set(tool.name, tool);

    // 发送工具注册事件
    this.context.eventBus.emit('tool:registered', {
      toolName: tool.name,
      tool,
    });
  }

  /**
   * 注册多个工具
   * @param tools 工具定义数组
   */
  registerMany(tools: ToolDefinition[]): void {
    tools.forEach(tool => this.register(tool));
  }

  /**
   * 获取工具
   * @param name 工具名称
   * @returns 工具定义
   */
  get(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  /**
   * 获取所有工具
   * @returns 工具定义数组
   */
  getAll(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }

  /**
   * 根据类别获取工具
   * @param category 工具类别
   * @returns 工具定义数组
   */
  getByCategory(category: ToolCategory): ToolDefinition[] {
    return Array.from(this.tools.values()).filter(
      tool => tool.category === category
    );
  }

  /**
   * 根据架构类型获取工具
   * @param architecture 架构类型
   * @returns 工具定义数组
   */
  getByArchitecture(architecture: ToolArchitecture): ToolDefinition[] {
    return Array.from(this.tools.values()).filter(
      tool => tool.architecture === architecture
    );
  }

  /**
   * 搜索工具
   * @param query 搜索查询（名称或描述）
   * @returns 工具定义数组
   */
  search(query: string): ToolDefinition[] {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.tools.values()).filter(
      tool =>
        tool.name.toLowerCase().includes(lowerQuery) ||
        tool.description.toLowerCase().includes(lowerQuery) ||
        tool.tags?.some(tag => tag.toLowerCase().includes(lowerQuery))
    );
  }

  /**
   * 检查工具是否存在
   * @param name 工具名称
   * @returns 是否存在
   */
  has(name: string): boolean {
    return this.tools.has(name);
  }

  /**
   * 移除工具
   * @param name 工具名称
   */
  unregister(name: string): void {
    if (this.tools.has(name)) {
      this.tools.delete(name);
      
      // 发送工具移除事件
      this.context.eventBus.emit('tool:unregistered', {
        toolName: name,
      });
    }
  }

  /**
   * 清除所有工具
   */
  clear(): void {
    this.tools.clear();
  }

  /**
   * 获取工具数量
   * @returns 工具数量
   */
  getCount(): number {
    return this.tools.size;
  }

  /**
   * 验证工具定义
   * @param tool 工具定义
   */
  private validateTool(tool: ToolDefinition): void {
    if (!tool.name || typeof tool.name !== 'string') {
      throw new Error('Tool name is required and must be a string');
    }

    if (!tool.description || typeof tool.description !== 'string') {
      throw new Error('Tool description is required and must be a string');
    }

    if (!Object.values(ToolCategory).includes(tool.category)) {
      throw new Error(`Invalid tool category: ${tool.category}`);
    }

    if (!Object.values(ToolArchitecture).includes(tool.architecture)) {
      throw new Error(`Invalid tool architecture: ${tool.architecture}`);
    }

    if (!tool.parameters || typeof tool.parameters !== 'object') {
      throw new Error('Tool parameters must be an object');
    }
  }
}

