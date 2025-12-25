/**
 * Function Calling 相关类型定义
 */

import { ToolDefinition } from '../../tools/types';

/**
 * Function Calling 工具定义格式（OpenAI 格式）
 */
export interface FunctionCallingTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, any>;
      required: string[];
    };
  };
}

/**
 * LLM 工具调用请求
 */
export interface ToolCall {
  id: string;                    // 调用 ID
  type: 'function';
  function: {
    name: string;                // 工具名称
    arguments: string;            // JSON 字符串格式的参数
  };
}

/**
 * LLM 工具调用响应
 */
export interface ToolCallResponse {
  tool_call_id: string;          // 对应的调用 ID
  role: 'tool';
  name: string;                  // 工具名称
  content: string;               // 结果内容（JSON 字符串或文本）
}

/**
 * Function Calling 适配器接口
 */
export interface FunctionCallingAdapter {
  /**
   * 将工具定义转换为 LLM 格式
   */
  convertTools(tools: ToolDefinition[]): FunctionCallingTool[];

  /**
   * 解析 LLM 返回的工具调用
   */
  parseToolCalls(response: any): ToolCall[];

  /**
   * 构建工具调用响应消息
   */
  buildToolResponse(callId: string, toolName: string, result: any): ToolCallResponse;
}

/**
 * 工具调用编排器接口
 */
export interface ToolCallOrchestrator {
  /**
   * 执行单轮工具调用
   */
  executeRound(
    toolCalls: ToolCall[],
    context: any
  ): Promise<ToolCallResponse[]>;

  /**
   * 执行多轮工具调用（链式调用）
   */
  executeChain(
    initialCalls: ToolCall[],
    context: any,
    maxRounds?: number
  ): Promise<{
    responses: ToolCallResponse[];
    rounds: number;
  }>;
}

