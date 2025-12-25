/**
 * 用户行为分析器
 * 使用 LLM 分析用户交互历史，提取行为特征和权重
 */

import { ToolContext } from '../tools/types';
import { getOllamaClient, ChatMessage } from '../llm/ollama';
import { logger } from '../observability/logger';
import { UserProfile } from './profile';

/**
 * 交互历史记录
 */
export interface InteractionHistory {
  timestamp: string;
  message: string;
  intent?: string;
  toolsUsed?: string[];
  responseLength?: number;
  userSatisfaction?: number; // 0-1，如果可获取
  methodology?: string; // 用户明确要求的方法论
}

/**
 * 行为特征分析结果
 */
export interface BehaviorAnalysis {
  // 方法论偏好（带权重）
  methodologyPreferences: Array<{
    methodology: 'PDCA' | '5W2H' | 'Agile' | 'Waterfall' | 'custom';
    weight: number; // 0-1
    confidence: number; // 0-1
    evidence: string[]; // 支持证据
  }>;
  
  // 沟通风格
  communicationStyle: {
    style: 'direct' | 'detailed' | 'concise' | 'collaborative';
    weight: number;
    evidence: string[];
  };
  
  // 问题解决方式
  problemSolvingApproach: {
    approach: 'systematic' | 'exploratory' | 'pragmatic' | 'theoretical';
    weight: number;
    evidence: string[];
  };
  
  // 技术偏好
  technicalPreferences: {
    languages?: string[];
    frameworks?: string[];
    patterns?: string[];
  };
  
  // 工具使用偏好
  toolUsagePattern: {
    preferredTools: string[];
    autoToolUsage: boolean; // 是否偏好自动使用工具
  };
}

/**
 * 用户行为分析器
 */
export class BehaviorAnalyzer {
  /**
   * 分析用户行为特征
   */
  async analyzeBehavior(
    history: InteractionHistory[],
    context: ToolContext
  ): Promise<BehaviorAnalysis> {
    if (history.length === 0) {
      return this.getDefaultAnalysis();
    }
    
    try {
      // 构建分析提示词
      const prompt = this.buildAnalysisPrompt(history);
      
      const ollamaClient = getOllamaClient();
      const messages: ChatMessage[] = [
        {
          role: 'user',
          content: prompt
        }
      ];
      
      const response = await ollamaClient.chat({
        messages,
        stream: false,
        traceId: `behavior-analysis-${Date.now()}`
      });
      
      // 解析 LLM 响应
      return this.parseAnalysisResponse(response.message || '', history);
    } catch (error: any) {
      logger.error('behavior.analyzer', 'analysis.failed', error.message || 'Unknown error', {
        error: error.message,
        stack: error.stack
      });
      
      // 降级：基于规则的简单分析
      return this.fallbackAnalysis(history);
    }
  }
  
  /**
   * 构建分析提示词
   */
  private buildAnalysisPrompt(history: InteractionHistory[]): string {
    const recentHistory = history.slice(-20); // 只分析最近20条
    
    const historyText = recentHistory.map((h, i) => {
      return `${i + 1}. [${h.timestamp}] 用户: "${h.message}"
   - 意图: ${h.intent || '未知'}
   - 使用工具: ${h.toolsUsed?.join(', ') || '无'}
   ${h.methodology ? `- 明确要求方法论: ${h.methodology}` : ''}`;
    }).join('\n\n');
    
    return `你是一个专业的用户行为分析专家。请分析以下用户交互历史，提取用户的行为特征和偏好。

## 用户交互历史
${historyText}

## 分析要求
1. **方法论偏好分析**：
   - 分析用户在不同场景下使用的方法论（PDCA、5W2H、Agile、Waterfall等）
   - 如果用户明确要求了某个方法论，记录为高权重
   - 如果没有明确要求，根据交互模式推断最可能的方法论
   - 为每个方法论分配权重（0-1）和置信度（0-1）
   - 提供支持证据（具体的交互记录）

2. **沟通风格分析**：
   - 分析用户的沟通方式：direct（直接）、detailed（详细）、concise（简洁）、collaborative（协作）
   - 分配权重和证据

3. **问题解决方式分析**：
   - 分析用户的问题解决倾向：systematic（系统化）、exploratory（探索性）、pragmatic（实用主义）、theoretical（理论化）
   - 分配权重和证据

4. **技术偏好分析**：
   - 提取用户常用的编程语言、框架、设计模式

5. **工具使用偏好**：
   - 分析用户是否偏好自动使用工具，还是手动选择

## 输出格式（JSON）
{
  "methodologyPreferences": [
    {
      "methodology": "PDCA|5W2H|Agile|Waterfall|custom",
      "weight": 0.0-1.0,
      "confidence": 0.0-1.0,
      "evidence": ["证据1", "证据2"]
    }
  ],
  "communicationStyle": {
    "style": "direct|detailed|concise|collaborative",
    "weight": 0.0-1.0,
    "evidence": ["证据1"]
  },
  "problemSolvingApproach": {
    "approach": "systematic|exploratory|pragmatic|theoretical",
    "weight": 0.0-1.0,
    "evidence": ["证据1"]
  },
  "technicalPreferences": {
    "languages": ["Python", "TypeScript"],
    "frameworks": ["React"],
    "patterns": ["MVC"]
  },
  "toolUsagePattern": {
    "preferredTools": ["read_file", "list_files"],
    "autoToolUsage": true
  }
}

请直接输出 JSON，不要包含任何解释性文字。`;
  }
  
  /**
   * 解析分析响应
   */
  private parseAnalysisResponse(
    llmResponse: string,
    history: InteractionHistory[]
  ): BehaviorAnalysis {
    try {
      const jsonMatch = llmResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        
        // 验证和规范化数据
        return {
          methodologyPreferences: this.normalizeMethodologyPreferences(
            parsed.methodologyPreferences || [],
            history
          ),
          communicationStyle: parsed.communicationStyle || {
            style: 'direct',
            weight: 0.5,
            evidence: []
          },
          problemSolvingApproach: parsed.problemSolvingApproach || {
            approach: 'systematic',
            weight: 0.5,
            evidence: []
          },
          technicalPreferences: parsed.technicalPreferences || {},
          toolUsagePattern: parsed.toolUsagePattern || {
            preferredTools: [],
            autoToolUsage: true
          }
        };
      }
    } catch (error: any) {
      logger.warn('behavior.analyzer', 'parse.failed', '解析 LLM 响应失败', {
        error: error.message,
        response: llmResponse
      });
    }
    
    // 降级分析
    return this.fallbackAnalysis(history);
  }
  
  /**
   * 规范化方法论偏好（处理明确要求 vs 推断）
   */
  private normalizeMethodologyPreferences(
    preferences: any[],
    history: InteractionHistory[]
  ): BehaviorAnalysis['methodologyPreferences'] {
    const result: BehaviorAnalysis['methodologyPreferences'] = [];
    const explicitMethods = new Set<string>();
    
    // 先处理明确要求的方法论（高优先级）
    history.forEach(h => {
      if (h.methodology) {
        explicitMethods.add(h.methodology);
        const existing = result.find(r => r.methodology === h.methodology);
        if (existing) {
          existing.weight = Math.min(1, existing.weight + 0.2); // 明确要求增加权重
          existing.confidence = 1.0; // 明确要求置信度为1
          existing.evidence.push(`用户明确要求: "${h.message}"`);
        } else {
          result.push({
            methodology: h.methodology as any,
            weight: 0.9, // 明确要求高权重
            confidence: 1.0,
            evidence: [`用户明确要求: "${h.message}"`]
          });
        }
      }
    });
    
    // 添加推断的方法论（如果没有明确要求，使用推断的）
    preferences.forEach((pref: any) => {
      if (!explicitMethods.has(pref.methodology)) {
        result.push({
          methodology: pref.methodology,
          weight: pref.weight || 0.5,
          confidence: pref.confidence || 0.6,
          evidence: pref.evidence || []
        });
      }
    });
    
    // 按权重排序
    result.sort((a, b) => b.weight - a.weight);
    
    return result;
  }
  
  /**
   * 降级分析（基于规则）
   */
  private fallbackAnalysis(history: InteractionHistory[]): BehaviorAnalysis {
    // 检查是否有明确的方法论要求
    const explicitMethods = history
      .filter(h => h.methodology)
      .map(h => h.methodology!);
    
    const methodologyPreferences: BehaviorAnalysis['methodologyPreferences'] = [];
    
    if (explicitMethods.length > 0) {
      // 使用明确要求的方法论
      const methodCounts = new Map<string, number>();
      explicitMethods.forEach(m => {
        methodCounts.set(m, (methodCounts.get(m) || 0) + 1);
      });
      
      methodCounts.forEach((count, method) => {
        methodologyPreferences.push({
          methodology: method as any,
          weight: Math.min(1, 0.7 + count * 0.1),
          confidence: 1.0,
          evidence: [`用户明确要求 ${count} 次`]
        });
      });
    } else {
      // 默认使用 PDCA
      methodologyPreferences.push({
        methodology: 'PDCA',
        weight: 0.5,
        confidence: 0.5,
        evidence: ['默认推断']
      });
    }
    
    return {
      methodologyPreferences,
      communicationStyle: {
        style: 'direct',
        weight: 0.5,
        evidence: []
      },
      problemSolvingApproach: {
        approach: 'systematic',
        weight: 0.5,
        evidence: []
      },
      technicalPreferences: {},
      toolUsagePattern: {
        preferredTools: [],
        autoToolUsage: true
      }
    };
  }
  
  /**
   * 获取默认分析结果
   */
  private getDefaultAnalysis(): BehaviorAnalysis {
    return {
      methodologyPreferences: [{
        methodology: 'PDCA',
        weight: 0.5,
        confidence: 0.3,
        evidence: ['无历史数据，使用默认']
      }],
      communicationStyle: {
        style: 'direct',
        weight: 0.5,
        evidence: []
      },
      problemSolvingApproach: {
        approach: 'systematic',
        weight: 0.5,
        evidence: []
      },
      technicalPreferences: {},
      toolUsagePattern: {
        preferredTools: [],
        autoToolUsage: true
      }
    };
  }
  
  /**
   * 将分析结果应用到用户画像
   */
  applyToProfile(
    analysis: BehaviorAnalysis,
    profile: UserProfile
  ): UserProfile {
    // 更新方法论偏好（使用权重最高的）
    if (analysis.methodologyPreferences.length > 0) {
      const topMethod = analysis.methodologyPreferences[0];
      if (!profile.behavior) {
        profile.behavior = {};
      }
      profile.behavior.preferredMethodology = topMethod.methodology;
    }
    
    // 更新沟通风格
    if (analysis.communicationStyle) {
      if (!profile.personality) {
        profile.personality = {};
      }
      profile.personality.communicationStyle = analysis.communicationStyle.style;
    }
    
    // 更新问题解决方式
    if (analysis.problemSolvingApproach) {
      if (!profile.personality) {
        profile.personality = {};
      }
      profile.personality.problemSolvingApproach = analysis.problemSolvingApproach.approach;
    }
    
    // 更新技术偏好
    if (analysis.technicalPreferences) {
      if (!profile.expertise) {
        profile.expertise = {};
      }
      if (analysis.technicalPreferences.languages) {
        profile.expertise.languages = analysis.technicalPreferences.languages;
      }
      if (analysis.technicalPreferences.frameworks) {
        profile.expertise.frameworks = analysis.technicalPreferences.frameworks;
      }
    }
    
    // 更新工具使用偏好
    if (analysis.toolUsagePattern) {
      if (!profile.preferences) {
        profile.preferences = {};
      }
      profile.preferences.toolUsagePreference = analysis.toolUsagePattern.autoToolUsage 
        ? 'automatic' 
        : 'manual';
    }
    
    return profile;
  }
}

export const behaviorAnalyzer = new BehaviorAnalyzer();

