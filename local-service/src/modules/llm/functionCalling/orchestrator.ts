/**
 * 工具调用编排器实现
 * 支持多轮工具调用循环
 */

import { ToolCall, ToolCallResponse, ToolCallOrchestrator } from './types';
import { toolExecutor } from '../../tools/executor/executor';
import { ToolContext } from '../../tools/types';
import { logger } from '../../observability/logger';

/**
 * 工具调用编排器实现类
 */
export class ToolCallOrchestratorImpl implements ToolCallOrchestrator {
  /**
   * 执行单轮工具调用
   */
  async executeRound(
    toolCalls: ToolCall[],
    context: ToolContext
  ): Promise<ToolCallResponse[]> {
    const responses: ToolCallResponse[] = [];

    for (const call of toolCalls) {
      try {
        // 解析参数
        const params = JSON.parse(call.function.arguments);
        
        // 执行工具
        const result = await toolExecutor.execute(
          call.function.name,
          params,
          context
        );

        // 构建响应
        const response: ToolCallResponse = {
          tool_call_id: call.id,
          role: 'tool',
          name: call.function.name,
          content: result.success 
            ? (typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2))
            : `错误：${result.error || '工具执行失败'}`
        };

        responses.push(response);

        logger.info('local-service.tools', 'tool.executed', `工具调用成功: ${call.function.name}`, {
          toolName: call.function.name,
          success: result.success,
          traceId: context.traceId
        });
      } catch (error: any) {
        logger.error('local-service.tools', 'tool.execution.failed', `工具调用失败: ${call.function.name}`, {
          toolName: call.function.name,
          error: error.message,
          traceId: context.traceId
        });

        responses.push({
          tool_call_id: call.id,
          role: 'tool',
          name: call.function.name,
          content: `错误：${error.message || '工具执行异常'}`
        });
      }
    }

    return responses;
  }

  /**
   * 执行多轮工具调用（链式调用）
   * 支持 LLM 根据工具结果决定是否继续调用工具
   */
  async executeChain(
    initialCalls: ToolCall[],
    context: ToolContext,
    maxRounds: number = Number.MAX_SAFE_INTEGER // 默认不限制轮数，由调用方决定
  ): Promise<{
    responses: ToolCallResponse[];
    rounds: number;
  }> {
    const allResponses: ToolCallResponse[] = [];
    let currentCalls = initialCalls;
    let rounds = 0;

    while (currentCalls.length > 0 && rounds < maxRounds) {
      rounds++;
      
      // 执行当前轮次的工具调用
      const roundResponses = await this.executeRound(currentCalls, context);
      allResponses.push(...roundResponses);

      // 检查是否还有后续调用（这里简化处理，实际应该由 LLM 决定）
      // 如果所有工具都成功执行，可能不需要继续调用
      const allSuccess = roundResponses.every(r => !r.content.startsWith('错误：'));
      
      if (allSuccess) {
        // 所有工具调用成功，结束链式调用
        break;
      }

      // 如果有失败的工具调用，可能需要重试或调用其他工具
      // 这里简化处理，实际应该由 LLM 根据结果决定
      currentCalls = [];
    }

    return {
      responses: allResponses,
      rounds
    };
  }
}

/**
 * 全局工具调用编排器实例
 */
export const toolCallOrchestrator = new ToolCallOrchestratorImpl();

