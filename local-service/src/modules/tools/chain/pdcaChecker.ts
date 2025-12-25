/**
 * PDCA Check 机制
 * 在任务链执行过程中，每次任务完成后进行 Check，判断是否需要继续或停止
 */

import { ToolResult } from '../types';
import { logger } from '../../observability/logger';
import { ollamaClient } from '../../llm/ollama';

export interface PDCACheckResult {
  shouldContinue: boolean;      // 是否应该继续执行
  shouldStop: boolean;           // 是否应该停止（检测到死循环或无效执行）
  reason: string;                // 原因说明
  suggestion?: string;           // 建议
}

/**
 * PDCA Checker
 */
export class PDCAChecker {
  private executionHistory: Map<string, Array<{ toolName: string; params: string; timestamp: number }>> = new Map();
  private readonly MAX_HISTORY_SIZE = 10;  // 最多记录 10 次执行历史
  private readonly MAX_REPEAT_COUNT = 3;    // 最多允许重复 3 次
  
  /**
   * 检查任务执行结果（PDCA Check 阶段）
   */
  async checkTaskResult(
    toolName: string,
    params: Record<string, any>,
    result: ToolResult,
    traceId: string,
    previousResults: Array<{ toolName: string; result: ToolResult }> = []
  ): Promise<PDCACheckResult> {
    const historyKey = traceId;
    
    // 1. 检查是否重复执行（死循环检测）
    const repeatCheck = this.checkRepeatedExecution(historyKey, toolName, params);
    if (repeatCheck.shouldStop) {
      return {
        shouldContinue: false,
        shouldStop: true,
        reason: `检测到重复执行：${repeatCheck.reason}`,
        suggestion: '请检查任务链是否正确，或是否需要调整执行策略'
      };
    }
    
    // 2. 记录执行历史
    this.recordExecution(historyKey, toolName, params);
    
    // 3. 使用 LLM 进行 PDCA Check（分析执行结果是否有效）
    const llmCheck = await this.performLLMCheck(
      toolName,
      params,
      result,
      previousResults,
      traceId
    );
    
    // 4. 综合判断
    if (llmCheck.shouldStop) {
      return {
        shouldContinue: false,
        shouldStop: true,
        reason: llmCheck.reason,
        suggestion: llmCheck.suggestion
      };
    }
    
    return {
      shouldContinue: !llmCheck.shouldStop,
      shouldStop: false,
      reason: llmCheck.reason,
      suggestion: llmCheck.suggestion
    };
  }
  
  /**
   * 检查是否重复执行
   */
  private checkRepeatedExecution(
    historyKey: string,
    toolName: string,
    params: Record<string, any>
  ): { shouldStop: boolean; reason: string } {
    const history = this.executionHistory.get(historyKey) || [];
    const paramsStr = JSON.stringify(params);
    
    // 检查最近 N 次执行中是否有相同的工具和参数
    const recentExecutions = history.slice(-this.MAX_REPEAT_COUNT);
    const repeatCount = recentExecutions.filter(
      exec => exec.toolName === toolName && exec.params === paramsStr
    ).length;
    
    if (repeatCount >= this.MAX_REPEAT_COUNT) {
      return {
        shouldStop: true,
        reason: `工具 ${toolName} 已重复执行 ${repeatCount} 次，参数相同，可能陷入死循环`
      };
    }
    
    // 检查是否有循环模式（A -> B -> A -> B）
    if (history.length >= 4) {
      const last4 = history.slice(-4);
      const pattern1 = [last4[0].toolName, last4[1].toolName];
      const pattern2 = [last4[2].toolName, last4[3].toolName];
      
      if (pattern1[0] === pattern2[0] && pattern1[1] === pattern2[1]) {
        return {
          shouldStop: true,
          reason: `检测到循环执行模式：${pattern1.join(' -> ')} -> ${pattern2.join(' -> ')}`
        };
      }
    }
    
    return { shouldStop: false, reason: '' };
  }
  
  /**
   * 记录执行历史
   */
  private recordExecution(
    historyKey: string,
    toolName: string,
    params: Record<string, any>
  ): void {
    if (!this.executionHistory.has(historyKey)) {
      this.executionHistory.set(historyKey, []);
    }
    
    const history = this.executionHistory.get(historyKey)!;
    const paramsStr = JSON.stringify(params);
    
    history.push({
      toolName,
      params: paramsStr,
      timestamp: Date.now()
    });
    
    // 限制历史记录大小
    if (history.length > this.MAX_HISTORY_SIZE) {
      history.shift();
    }
  }
  
  /**
   * 使用 LLM 进行 PDCA Check
   */
  private async performLLMCheck(
    toolName: string,
    params: Record<string, any>,
    result: ToolResult,
    previousResults: Array<{ toolName: string; result: ToolResult }>,
    traceId: string
  ): Promise<PDCACheckResult> {
    // 构建检查提示词
    const previousResultsText = previousResults.length > 0
      ? previousResults.map((r, idx) => 
          `${idx + 1}. ${r.toolName}: ${r.result.success ? '成功' : '失败'} - ${r.result.error || '无错误'}`
        ).join('\n')
      : '无';
    
    const prompt = `请对以下任务执行结果进行 PDCA Check（检查阶段）：

**任务信息**：
- 工具名称：${toolName}
- 参数：${JSON.stringify(params, null, 2)}
- 执行结果：${result.success ? '成功' : '失败'}
- 错误信息：${result.error || '无'}
- 数据预览：${typeof result.data === 'string' 
  ? result.data.substring(0, 500) 
  : JSON.stringify(result.data).substring(0, 500)}

**之前的执行历史**：
${previousResultsText}

请分析：
1. 本次执行是否有效（是否达到了预期目标）
2. 是否应该继续执行后续任务
3. 是否检测到死循环或无效执行（例如：重复执行相同操作、执行结果没有进展）

只返回 JSON 格式：
{
  "shouldContinue": true/false,
  "shouldStop": true/false,
  "reason": "原因说明",
  "suggestion": "建议（可选）"
}

只返回 JSON，不要其他文字。`;

    try {
      const response = await ollamaClient.chat({
        messages: [
          { role: 'system', content: '你是一个任务执行检查助手，负责进行 PDCA Check，判断任务执行是否有效，是否应该继续。' },
          { role: 'user', content: prompt }
        ],
        stream: false,
        traceId: `pdca-check-${traceId}`
      });
      
      // 解析 JSON
      try {
        const jsonMatch = response.message.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          return {
            shouldContinue: parsed.shouldContinue === true,
            shouldStop: parsed.shouldStop === true,
            reason: parsed.reason || '未提供原因',
            suggestion: parsed.suggestion
          };
        } else {
          throw new Error('No JSON found in response');
        }
      } catch (e) {
        // 如果解析失败，使用规则判断
        logger.warn('tools.pdca', 'check.parse.failed', 'PDCA Check JSON 解析失败，使用规则判断', {
          traceId,
          response: response.message.substring(0, 200)
        });
        return this.fallbackCheck(toolName, result, previousResults);
      }
    } catch (error: any) {
      logger.error('tools.pdca', 'check.llm.failed', 'PDCA Check LLM 调用失败', {
        traceId,
        error: error.message
      });
      
      // 降级到规则判断
      return this.fallbackCheck(toolName, result, previousResults);
    }
  }
  
  /**
   * 降级方案：规则判断
   */
  private fallbackCheck(
    toolName: string,
    result: ToolResult,
    previousResults: Array<{ toolName: string; result: ToolResult }>
  ): PDCACheckResult {
    // 如果执行失败，检查是否是重复失败
    if (!result.success) {
      const recentFailures = previousResults
        .slice(-3)
        .filter(r => !r.result.success && r.toolName === toolName)
        .length;
      
      if (recentFailures >= 2) {
        return {
          shouldContinue: false,
          shouldStop: true,
          reason: `工具 ${toolName} 连续失败 ${recentFailures + 1} 次，可能存在问题`,
          suggestion: '请检查工具参数是否正确，或是否需要调整执行策略'
        };
      }
    }
    
    // 默认继续执行
    return {
      shouldContinue: true,
      shouldStop: false,
      reason: '执行结果正常，可以继续'
    };
  }
  
  /**
   * 重置执行历史（用于新的任务链）
   */
  resetHistory(traceId: string): void {
    this.executionHistory.delete(traceId);
  }
  
  /**
   * 获取执行历史（用于调试）
   */
  getHistory(traceId: string): Array<{ toolName: string; params: string; timestamp: number }> {
    return this.executionHistory.get(traceId) || [];
  }
}

/**
 * 全局 PDCA Checker 实例
 */
export const pdcaChecker = new PDCAChecker();

