/**
 * 工具推荐器
 * 根据用户意图和上下文，推荐合适的工具
 */

import { ToolDefinition } from './types';
import { toolRegistry } from './registry';
import { IntentType, IntentResult } from '../intent/intentDetector';

/**
 * 工具推荐结果
 */
export interface ToolRecommendation {
  tool: ToolDefinition;
  reason: string;        // 推荐理由
  priority: number;      // 优先级（0-1，越高越优先）
  required: boolean;     // 是否必需
}

/**
 * 工具推荐器
 */
export class ToolRecommender {
  /**
   * 根据意图推荐工具
   */
  recommendTools(intent: IntentResult, context?: {
    hasFilePath?: boolean;
    filePath?: string;
    isModification?: boolean;
  }): ToolRecommendation[] {
    const recommendations: ToolRecommendation[] = [];
    const allTools = toolRegistry.getAll();

    // 根据意图类型推荐工具
    switch (intent.type) {
      case IntentType.QUERY:
        // 查询类：优先使用 read_file, list_files
        this.addTool(allTools, 'read_file', recommendations, {
          priority: 0.9,
          reason: '查询文件内容需要先读取文件'
        });
        this.addTool(allTools, 'list_files', recommendations, {
          priority: 0.7,
          reason: '查询项目结构需要列出文件'
        });
        break;

      case IntentType.ANALYZE:
        // 分析类：推荐代码分析工具
        if (context?.hasFilePath) {
          this.addTool(allTools, 'read_file', recommendations, {
            priority: 1.0,
            required: true,
            reason: '分析代码必须先读取文件内容'
          });
          this.addTool(allTools, 'analyze_code_structure', recommendations, {
            priority: 0.8,
            reason: '分析代码结构有助于理解代码组织'
          });
          this.addTool(allTools, 'analyze_code_with_llm', recommendations, {
            priority: 0.6,
            reason: '深度分析代码的设计意图和潜在问题'
          });
        }
        this.addTool(allTools, 'search_code', recommendations, {
          priority: 0.5,
          reason: '搜索相关代码有助于全面分析'
        });
        break;

      case IntentType.MODIFY:
        // 修改类：必须先读取，然后分析
        if (context?.hasFilePath) {
          this.addTool(allTools, 'read_file', recommendations, {
            priority: 1.0,
            required: true,
            reason: '修改代码必须先读取现有文件内容'
          });
          
          // 根据修改类型决定是否需要深度分析
          const needsDeepAnalysis = this.needsDeepAnalysis(intent, context);
          if (needsDeepAnalysis) {
            this.addTool(allTools, 'analyze_code_structure', recommendations, {
              priority: 0.7,
              reason: '理解代码结构有助于正确修改'
            });
            this.addTool(allTools, 'analyze_code_with_llm', recommendations, {
              priority: 0.5,
              reason: '深度理解代码意图，避免破坏现有设计'
            });
          }
        }
        break;

      case IntentType.GENERATE:
        // 生成类：必须先了解项目现状
        this.addTool(allTools, 'list_files', recommendations, {
          priority: 1.0,
          required: true,
          reason: '生成代码前必须了解项目结构，避免生成不相关的代码'
        });
        // 尝试读取主要文件
        if (context?.filePath) {
          this.addTool(allTools, 'read_file', recommendations, {
            priority: 0.9,
            required: true,
            reason: '必须读取项目主要文件，了解现有代码风格和技术栈'
          });
        } else {
          // 如果没有指定文件，建议读取入口文件
          this.addTool(allTools, 'read_file', recommendations, {
            priority: 0.8,
            reason: '建议读取项目入口文件（main.py、app.py、index.js等），了解项目架构'
          });
        }
        this.addTool(allTools, 'search_code', recommendations, {
          priority: 0.6,
          reason: '搜索相似代码以保持一致性'
        });
        break;

      default:
        // 其他：提供基础工具
        this.addTool(allTools, 'read_file', recommendations, {
          priority: 0.5,
          reason: '读取文件是基础操作'
        });
    }

    // 按优先级排序
    return recommendations.sort((a, b) => b.priority - a.priority);
  }

  /**
   * 判断是否需要深度分析
   */
  private needsDeepAnalysis(intent: IntentResult, context?: any): boolean {
    // 如果是重构、优化等复杂操作，需要深度分析
    const complexKeywords = ['重构', '优化', '改进', 'refactor', 'optimize', 'improve'];
    const message = (context as any)?.message || '';
    return complexKeywords.some(keyword => message.toLowerCase().includes(keyword));
  }

  /**
   * 添加工具到推荐列表
   */
  private addTool(
    allTools: ToolDefinition[],
    toolName: string,
    recommendations: ToolRecommendation[],
    options: {
      priority: number;
      reason: string;
      required?: boolean;
    }
  ): void {
    const tool = allTools.find(t => t.name === toolName);
    if (tool) {
      recommendations.push({
        tool,
        reason: options.reason,
        priority: options.priority,
        required: options.required || false
      });
    }
  }

  /**
   * 获取工具使用建议（用于提示词）
   */
  getToolUsageGuidance(intent: IntentResult): string {
    const recommendations = this.recommendTools(intent);
    
    if (recommendations.length === 0) {
      return '';
    }

    let guidance = '\n## 推荐工具使用流程\n\n';
    guidance += '根据你的意图，建议按以下顺序使用工具：\n\n';

    recommendations.forEach((rec, index) => {
      guidance += `${index + 1}. **${rec.tool.name}**`;
      if (rec.required) {
        guidance += '（必需）';
      }
      guidance += `：${rec.reason}\n`;
      guidance += `   - 描述：${rec.tool.description}\n`;
    });

    guidance += '\n**注意**：工具调用是自动的，系统会根据需要自动选择合适的工具。\n';

    return guidance;
  }
}

/**
 * 全局工具推荐器实例
 */
export const toolRecommender = new ToolRecommender();

