/**
 * 基于 LLM 的任务链构建器
 * 使用 LLM 能力动态构建任务链，而非硬编码规则
 */

import { IntentResult, IntentType } from '../../intent/intentDetector';
import { ToolDefinition, ToolContext } from '../types';
import { toolRegistry } from '../registry';
import { OllamaClient, getOllamaClient, ChatMessage } from '../../llm/ollama';
import { logger } from '../../observability/logger';
import { UserProfile } from '../../user/profile';
import { TaskNode, TaskChain } from './taskChainBuilder';

export class LLMTaskChainBuilder {
  private ollamaClient: OllamaClient;
  
  constructor() {
    this.ollamaClient = getOllamaClient();
  }
  
  /**
   * 使用 LLM 构建任务链
   */
  async buildTaskChain(
    intent: IntentResult,
    context: {
      message: string;
      workspaceRoot: string;
      hasFilePath?: boolean;
      filePath?: string;
      isModification?: boolean;
      userProfile?: UserProfile;
    }
  ): Promise<TaskChain> {
    // 获取暴露给 LLM 的工具（与 Function Calling 保持一致）
    const availableTools = toolRegistry.getExposedTools();
    
    // 构建 LLM 提示词
    const prompt = this.buildTaskChainPrompt(intent, context, availableTools);
    
    try {
      const messages: ChatMessage[] = [
        {
          role: 'user',
          content: prompt
        }
      ];
      
      const response = await this.ollamaClient.chat({
        messages,
        stream: false,
        traceId: `taskchain-${Date.now()}`
      });
      
      // 解析 LLM 响应并构建任务链
      return this.parseTaskChainResponse(
        response.message || '',
        availableTools,
        intent,
        context
      );
    } catch (error: any) {
      logger.error('taskchain.llm', 'taskchain.build.failed', error.message || 'Unknown error', {
        error: error.message,
        stack: error.stack
      });
      
      // 降级到空任务链
      return { nodes: [], executionOrder: [] };
    }
  }
  
  /**
   * 构建任务链提示词
   */
  private buildTaskChainPrompt(
    intent: IntentResult,
    context: {
      message: string;
      workspaceRoot: string;
      hasFilePath?: boolean;
      filePath?: string;
      isModification?: boolean;
      userProfile?: UserProfile;
    },
    availableTools: ToolDefinition[]
  ): string {
    const parts: string[] = [];
    
    parts.push(`你是一个专业的任务链构建助手。根据用户意图和上下文，构建合理的工具调用任务链。

## 用户意图
- 类型: ${intent.type}
- 置信度: ${intent.confidence}
- 理由: ${intent.reason || '未知'}
${(intent as any).requiresExploration ? '- 需要主动探索: 是' : ''}
${(intent as any).methodology ? `- 建议方法论: ${(intent as any).methodology}` : ''}

## 用户消息
"${context.message}"

## 上下文信息
- 工作区根目录: ${context.workspaceRoot}
- 是否有文件路径: ${context.hasFilePath ? '是' : '否'}
${context.filePath ? `- 文件路径: ${context.filePath}` : ''}
${context.isModification ? '- 是修改操作: 是' : ''}

## 可用工具列表（只能使用以下工具，工具名必须完全匹配）
${availableTools.map((tool, index) => {
  return `${index + 1}. **${tool.name}**
   - 描述: ${tool.description || '无描述'}
   - 参数: ${JSON.stringify(tool.parameters || {})}
   - 必需参数: ${(tool.parameters?.required || []).join(', ') || '无'}`;
}).join('\n\n')}

**⚠️ 重要约束（必须严格遵守）**：
1. **只能使用上面列出的工具**，工具名必须完全匹配（区分大小写）
2. **工具名列表**：${availableTools.map(t => `"${t.name}"`).join(', ')}
3. 如果需要的功能没有对应工具，请：
   - 使用最接近的工具（如需要搜索代码，使用 "search_code" 而不是 "searchCode"）
   - 或组合多个工具来实现
4. **绝对不要**生成不存在的工具名，如果工具不存在，任务链会失败
5. 在构建任务链前，请仔细检查工具名是否在可用工具列表中

## 构建要求
1. 根据用户意图和消息，判断需要哪些工具（**只能从上面的可用工具列表中选择**）
2. **对于生成类意图（GENERATE），必须区分场景**：
   - **场景A：从0到1创建新功能**（如"实现订单管理"、"创建用户系统"）：
     * 先探索项目结构（list_files）了解技术栈和项目结构
     * 分析需求（analyze_code_with_llm 或 understand_project）理解业务需求
     * 设计数据结构（如果需要数据库，考虑使用 search_code 查找现有数据库设计模式）
     * 生成代码文件（通过 apply_code_changes，但任务链中不包含，由 LLM 在回答时生成）
   - **场景B：修改现有功能**（如"添加订单状态字段"）：
     * 先读取相关文件（read_file）了解现有实现
     * 分析代码结构（analyze_code_structure）理解依赖关系
     * 生成修改（通过 apply_code_changes）
3. **对于查询类意图（QUERY/ANALYZE）**，必须主动构建探索任务链：
   - 先列出项目文件（使用 list_files）
   - 读取关键配置文件（使用 read_file）
   - 分析代码结构（使用 analyze_code_structure 或 analyze_code_with_llm）
   - 提取功能模块（使用 understand_project）
4. 考虑工具之间的依赖关系
5. 遵循用户偏好的方法论（如 PDCA、5W2H）
6. 不要等待用户提供信息，主动探索
7. **工具名必须完全匹配可用工具列表中的名称**
8. **关键**：如果用户请求的功能在项目中不存在（从0到1），任务链必须包含探索和分析步骤，帮助 LLM 理解项目结构和技术栈，然后才能生成代码

## 输出格式（JSON）
{
  "nodes": [
    {
      "toolName": "list_files",
      "params": { "directory": ".", "recursive": false },
      "reason": "Plan: 了解项目结构",
      "required": true,
      "dependsOn": []
    }
  ],
  "executionOrder": ["list_files_0"]
}

请直接输出 JSON，不要包含任何解释性文字。`);
    
    // 添加用户画像
    if (context.userProfile) {
      parts.push(`\n## 用户画像
${this.formatUserProfile(context.userProfile)}`);
    }
    
    return parts.join('\n\n');
  }
  
  /**
   * 格式化用户画像
   */
  private formatUserProfile(profile: UserProfile): string {
    const parts: string[] = [];
    
    if (profile.behavior?.preferredMethodology) {
      parts.push(`- 偏好方法论: ${profile.behavior.preferredMethodology}`);
    }
    
    if (profile.preferences?.toolUsagePreference) {
      parts.push(`- 工具使用偏好: ${profile.preferences.toolUsagePreference}`);
    }
    
    return parts.join('\n');
  }
  
  /**
   * 解析任务链响应
   */
  private parseTaskChainResponse(
    llmResponse: string,
    availableTools: ToolDefinition[],
    intent: IntentResult,
    context: any
  ): TaskChain {
    try {
      // 提取 JSON
      const jsonMatch = llmResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        
        // 构建任务节点
        const nodes: TaskNode[] = [];
        const nodeIdMap = new Map<string, string>();
        
        if (Array.isArray(parsed.nodes)) {
          const invalidTools: string[] = [];
          
          parsed.nodes.forEach((nodeDef: any, index: number) => {
            const toolName = nodeDef.toolName;
            const tool = toolRegistry.get(toolName);
            
            if (tool) {
              const nodeId = `${toolName}_${index}`;
              nodeIdMap.set(nodeId, toolName);
              
              nodes.push({
                tool,
                params: nodeDef.params || {},
                reason: nodeDef.reason || '',
                required: nodeDef.required !== false,
                dependsOn: nodeDef.dependsOn || []
              });
            } else {
              // 工具不存在，记录警告
              invalidTools.push(toolName);
              logger.warn('taskchain.llm', 'taskchain.invalid.tool', 'LLM 生成了不存在的工具名', {
                toolName,
                availableTools: availableTools.map(t => t.name).join(', '),
                index,
                nodeDef: JSON.stringify(nodeDef)
              });
            }
          });
          
          // 如果有无效工具，记录警告
          if (invalidTools.length > 0) {
            logger.warn('taskchain.llm', 'taskchain.invalid.tools.summary', '任务链包含无效工具', {
              invalidTools,
              validNodeCount: nodes.length,
              totalNodeCount: parsed.nodes.length,
              availableTools: availableTools.map(t => t.name)
            });
          }
        }
        
        // 构建执行顺序
        const executionOrder = parsed.executionOrder || nodes.map((_, i) => `${nodes[i].tool.name}_${i}`);
        
        return {
          nodes,
          executionOrder
        };
      }
    } catch (error: any) {
      logger.warn('taskchain.llm', 'taskchain.parse.failed', '解析任务链响应失败', {
        error: error.message,
        response: llmResponse
      });
    }
    
    // 降级：返回空任务链
    return { nodes: [], executionOrder: [] };
  }
}

export const llmTaskChainBuilder = new LLMTaskChainBuilder();

