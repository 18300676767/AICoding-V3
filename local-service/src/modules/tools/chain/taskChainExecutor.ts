/**
 * 任务链执行器
 * 根据 TaskChain 的 executionOrder 顺序，实际调用工具执行任务。
 *
 * 设计目标：
 * - 复用现有的 toolExecutor（参数校验 / 权限校验 / 统一日志）
 * - 按拓扑排序好的 executionOrder 顺序依次执行
 * - 记录每个节点的执行结果，供后续 LLM 或上层逻辑使用
 * - 不直接做“自动重试 / 回滚”等复杂逻辑，将来可在此基础上扩展
 */

import { toolExecutor } from '../executor/executor';
import { toolRegistry } from '../registry';
import { TaskChain, TaskNode } from './taskChainBuilder';
import { ToolContext, ToolResult } from '../types';
import { logger } from '../../observability/logger';
import { pdcaChecker } from './pdcaChecker';

/**
 * 单个任务节点执行结果
 */
export interface TaskNodeResult {
  nodeId: string;
  toolName: string;
  success: boolean;
  result: ToolResult;
}

/**
 * 任务链执行结果
 */
export interface TaskChainExecutionResult {
  results: TaskNodeResult[];
  success: boolean; // 所有必需节点是否都执行成功
}

/**
 * 任务链执行器实现
 */
export class TaskChainExecutor {
  /**
   * 执行任务链
   *
   * @param taskChain 任务链定义（包含节点列表和执行顺序）
   * @param context   工具执行上下文（workspaceRoot / traceId 等）
   */
  async executeTaskChain(
    taskChain: TaskChain,
    context: ToolContext
  ): Promise<TaskChainExecutionResult> {
    const { nodes, executionOrder } = taskChain;

    if (!nodes || nodes.length === 0 || !executionOrder || executionOrder.length === 0) {
      return {
        results: [],
        success: true
      };
    }

    // 根据 TaskChainBuilder 中的约定，nodeId 形如 `${tool.name}_${index}`
    const nodeIdToNode = new Map<string, TaskNode>();
    nodes.forEach((node, index) => {
      const nodeId = `${node.tool.name}_${index}`;
      nodeIdToNode.set(nodeId, node);
    });

    const executionResults: TaskNodeResult[] = [];
    let allRequiredSucceeded = true;
    
    // 重置 PDCA Checker 历史（新的任务链）
    const traceId = context.traceId || `task-chain-${Date.now()}`;
    pdcaChecker.resetHistory(traceId);

    for (const nodeId of executionOrder) {
      const node = nodeIdToNode.get(nodeId);
      if (!node) {
        logger.warn('local-service.tools', 'taskChain.node.missing', '任务链中存在无法解析的节点ID', {
          nodeId,
          traceId: context.traceId,
          availableNodeIds: Array.from(nodeIdToNode.keys())
        });
        continue;
      }

      const toolName = node.tool.name;
      
      // 再次验证工具是否存在（双重保险）
      if (!node.tool || !toolRegistry.has(toolName)) {
        logger.error('local-service.tools', 'taskChain.tool.missing', '任务链节点引用的工具不存在', {
          nodeId,
          toolName,
          traceId: context.traceId
        });
        
        executionResults.push({
          nodeId,
          toolName,
          success: false,
          result: {
            success: false,
            error: `工具 "${toolName}" 不存在，无法执行`
          }
        });
        
        if (node.required) {
          allRequiredSucceeded = false;
        }
        continue;
      }

      logger.info('local-service.tools', 'taskChain.node.start', '开始执行任务链节点', {
        nodeId,
        toolName,
        required: node.required,
        paramsPreview: JSON.stringify(node.params).slice(0, 200),
        traceId: context.traceId
      });

      // 执行工具
      const result = await toolExecutor.execute(toolName, node.params, context);

      // ========== PDCA Check：检查执行结果 ==========
      const previousResults = executionResults.map(r => ({
        toolName: r.toolName,
        result: r.result
      }));
      
      const checkResult = await pdcaChecker.checkTaskResult(
        toolName,
        node.params,
        result,
        traceId,
        previousResults
      );
      
      logger.info('local-service.tools', 'taskChain.pdca.check', 'PDCA Check 完成', {
        nodeId,
        toolName,
        shouldContinue: checkResult.shouldContinue,
        shouldStop: checkResult.shouldStop,
        reason: checkResult.reason,
        traceId: context.traceId
      });
      
      // 如果检测到死循环或无效执行，停止任务链
      if (checkResult.shouldStop) {
        logger.error('local-service.tools', 'taskChain.stopped', '任务链因 PDCA Check 停止', {
          nodeId,
          toolName,
          reason: checkResult.reason,
          suggestion: checkResult.suggestion,
          traceId: context.traceId
        });
        
        // 记录当前节点的失败结果
        executionResults.push({
          nodeId,
          toolName,
          success: false,
          result: {
            success: false,
            error: `任务链已停止：${checkResult.reason}${checkResult.suggestion ? `。建议：${checkResult.suggestion}` : ''}`
          }
        });
        
        // 标记任务链失败
        allRequiredSucceeded = false;
        
        // 停止执行后续节点
        break;
      }
      
      // 如果 Check 建议不继续，但未要求停止，记录警告但继续执行
      if (!checkResult.shouldContinue && !checkResult.shouldStop) {
        logger.warn('local-service.tools', 'taskChain.pdca.warning', 'PDCA Check 建议不继续，但未要求停止', {
          nodeId,
          toolName,
          reason: checkResult.reason,
          traceId: context.traceId
        });
      }

      // ========== 动态调整：根据执行结果决定是否继续后续节点 ==========
      // 如果当前节点失败且是必需的，标记依赖它的节点为跳过
      if (!result.success && node.required) {
        allRequiredSucceeded = false;
        
        // 检查是否有后续节点依赖当前节点
        const dependentNodes = Array.from(nodeIdToNode.entries()).filter(([_, n]) => 
          n.dependsOn && n.dependsOn.includes(nodeId)
        );
        
        if (dependentNodes.length > 0) {
          logger.warn('local-service.tools', 'taskChain.dependency.failed', '必需节点失败，依赖节点将被跳过', {
            failedNodeId: nodeId,
            failedToolName: toolName,
            dependentNodeIds: dependentNodes.map(([id]) => id),
            traceId: context.traceId
          });
          
          // 标记依赖节点为跳过（在执行时会检查）
          dependentNodes.forEach(([dependentNodeId, dependentNode]) => {
            // 从 nodeIdToNode 中移除，这样后续循环会跳过
            nodeIdToNode.delete(dependentNodeId);
            
            // 记录跳过结果
            executionResults.push({
              nodeId: dependentNodeId,
              toolName: dependentNode.tool.name,
              success: false,
              result: {
                success: false,
                error: `依赖节点 "${nodeId}" 执行失败，跳过此节点`
              }
            });
            
            logger.info('local-service.tools', 'taskChain.node.skipped', '任务链节点因依赖失败被跳过', {
              skippedNodeId: dependentNodeId,
              skippedToolName: dependentNode.tool.name,
              failedNodeId: nodeId,
              traceId: context.traceId
            });
          });
        }
      }

      executionResults.push({
        nodeId,
        toolName,
        success: result.success,
        result
      });

      logger.info('local-service.tools', 'taskChain.node.completed', '任务链节点执行完成', {
        nodeId,
        toolName,
        success: result.success,
        required: node.required,
        traceId: context.traceId
      });
    }

    return {
      results: executionResults,
      success: allRequiredSucceeded
    };
  }
}

/**
 * 全局任务链执行器实例
 */
export const taskChainExecutor = new TaskChainExecutor();


