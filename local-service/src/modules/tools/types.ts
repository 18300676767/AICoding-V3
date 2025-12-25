/**
 * 工具管理相关类型定义
 */

/**
 * 工具架构类型
 */
export enum ToolArchitecture {
  LLM_DRIVEN = 'llm_driven',           // 推理型LLM工具
  COMMAND_EXECUTION = 'command_execution',  // 命令执行型工具
  STATIC_ANALYSIS = 'static_analysis',      // 静态分析型工具
  VECTOR_SEARCH = 'vector_search'           // 向量检索型工具
}

/**
 * 工具功能类别
 */
export enum ToolCategory {
  FILE_OPERATION = 'file_operation',         // 文件操作
  CODE_ANALYSIS = 'code_analysis',         // 代码分析
  CODE_UNDERSTANDING = 'code_understanding', // 代码理解
  CODE_MODIFICATION = 'code_modification',   // 代码修改
  EXECUTION = 'execution',                  // 执行操作
  DOCUMENTATION = 'documentation'           // 文档生成
}

/**
 * 工具定义
 */
export interface ToolDefinition {
  name: string;                  // 工具名称（唯一标识）
  description: string;           // 工具描述（用于 LLM 理解）
  category: ToolCategory;        // 工具功能类别
  architecture: ToolArchitecture; // 工具架构类型
  parameters: {
    type: 'object';
    properties: Record<string, ParameterDefinition>;
    required: string[];
  };
  permissions?: Permission[];    // 权限要求
  handler: ToolHandler;          // 工具处理函数
  promptFile?: string;          // 提示词文件路径（可选，LLM驱动型工具需要）
  exposedToLLM?: boolean;        // 是否暴露给 LLM（默认 true，用于 Function Calling）
}

/**
 * 参数定义
 */
export interface ParameterDefinition {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description: string;           // 参数描述
  enum?: string[];              // 枚举值（可选）
  default?: any;                // 默认值（可选）
  items?: ParameterDefinition; // 数组元素类型（当 type 为 'array' 时）
  properties?: Record<string, ParameterDefinition>; // 对象属性（当 type 为 'object' 时）
}

/**
 * 权限定义
 */
export interface Permission {
  type: 'read' | 'write' | 'execute';
  resource: string;             // 资源模式（如 'file:**/*.ts', 'vector:**'）
  condition?: (params: any) => boolean; // 条件函数（可选）
}

/**
 * 工具处理函数
 */
export type ToolHandler = (
  params: Record<string, any>,
  context: ToolContext
) => Promise<ToolResult>;

/**
 * 工具执行上下文
 */
export interface ToolContext {
  workspaceRoot: string;         // 工作区根目录
  userId?: string;               // 用户 ID（可选）
  sessionId: string;             // 会话 ID
  traceId?: string;              // 追踪 ID（可选）
}

/**
 * 工具执行结果
 */
export interface ToolResult {
  success: boolean;              // 是否成功
  data?: any;                    // 结果数据
  error?: string;                // 错误信息（如果失败）
  metadata?: {                   // 元数据
    duration?: number;           // 执行耗时（毫秒）
    cached?: boolean;           // 是否来自缓存
    [key: string]: any;
  };
}

/**
 * 工具注册表接口
 */
export interface ToolRegistry {
  /**
   * 注册工具
   */
  register(tool: ToolDefinition): void;

  /**
   * 获取工具定义
   */
  get(name: string): ToolDefinition | undefined;

  /**
   * 获取所有工具定义
   */
  getAll(): ToolDefinition[];

  /**
   * 获取暴露给 LLM 的工具定义（用于 Function Calling）
   * 只返回 exposedToLLM !== false 的工具
   */
  getExposedTools(): ToolDefinition[];

  /**
   * 检查工具是否存在
   */
  has(name: string): boolean;
}

/**
 * 工具执行器接口
 */
export interface ToolExecutor {
  /**
   * 执行工具
   */
  execute(
    toolName: string,
    params: Record<string, any>,
    context: ToolContext
  ): Promise<ToolResult>;

  /**
   * 批量执行工具
   */
  executeBatch(
    calls: Array<{ toolName: string; params: Record<string, any> }>,
    context: ToolContext
  ): Promise<ToolResult[]>;
}

