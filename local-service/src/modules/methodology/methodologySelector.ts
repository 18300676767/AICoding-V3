/**
 * 方法论选择器
 * 根据场景特征自动选择最合适的方法论
 */

import { IntentResult, IntentType } from '../intent/intentDetector';
import { getOllamaClient, ChatMessage } from '../llm/ollama';
import { logger } from '../observability/logger';
import { UserProfile } from '../user/profile';

/**
 * 方法论定义
 */
export interface Methodology {
  id: string;
  name: string;
  description: string;
  applicableScenarios: string[];  // 适用场景
  intentTypes: IntentType[];      // 适用的意图类型
  complexity: 'low' | 'medium' | 'high';  // 适合的任务复杂度
  phases: string[];               // 方法论阶段
  guidelines: string;             // 使用指南
}

/**
 * 预定义的方法论库
 */
export const METHODOLOGIES: Record<string, Methodology> = {
  PDCA: {
    id: 'PDCA',
    name: 'PDCA 循环',
    description: 'Plan（计划）→ Do（执行）→ Check（检查）→ Act（改进）的持续改进循环',
    applicableScenarios: [
      '问题解决',
      '持续改进',
      '质量提升',
      '流程优化',
      '代码重构'
    ],
    intentTypes: [IntentType.ANALYZE, IntentType.MODIFY],
    complexity: 'medium',
    phases: ['Plan', 'Do', 'Check', 'Act'],
    guidelines: '按照 Plan（计划）→ Do（执行）→ Check（检查）→ Act（改进）的流程组织你的分析和回答。每个阶段都要明确目标、执行验证、检查结果、改进方案。'
  },
  '5W2H': {
    id: '5W2H',
    name: '5W2H 分析法',
    description: 'What/Why/Who/When/Where/How/How much 全面分析问题',
    applicableScenarios: [
      '需求分析',
      '问题诊断',
      '项目规划',
      '信息收集',
      '决策分析'
    ],
    intentTypes: [IntentType.QUERY, IntentType.ANALYZE],
    complexity: 'low',
    phases: ['What', 'Why', 'Who', 'When', 'Where', 'How', 'How much'],
    guidelines: '请使用 5W2H 方法（What/Why/Who/When/Where/How/How much）结构化你的分析和回答。确保覆盖所有维度，全面理解问题。'
  },
  Agile: {
    id: 'Agile',
    name: '敏捷开发',
    description: '快速迭代、持续交付、响应变化',
    applicableScenarios: [
      '功能开发',
      '快速原型',
      '迭代改进',
      '用户故事',
      '持续集成'
    ],
    intentTypes: [IntentType.GENERATE, IntentType.MODIFY],
    complexity: 'medium',
    phases: ['需求分析', '设计', '实现', '测试', '回顾'],
    guidelines: '请采用敏捷开发方法，快速迭代、持续改进。优先实现核心功能，然后逐步完善。每个迭代都要有可交付的价值。'
  },
  Waterfall: {
    id: 'Waterfall',
    name: '瀑布模型',
    description: '按阶段顺序执行：需求分析 → 设计 → 实现 → 测试 → 部署',
    applicableScenarios: [
      '大型项目',
      '需求明确',
      '文档驱动',
      '阶段交付',
      '正式流程'
    ],
    intentTypes: [IntentType.GENERATE, IntentType.MODIFY],
    complexity: 'high',
    phases: ['需求分析', '设计', '实现', '测试', '部署', '维护'],
    guidelines: '请采用瀑布模型，按阶段顺序执行：需求分析 → 设计 → 实现 → 测试 → 部署。每个阶段都要有明确的输出和验证。'
  },
  TDD: {
    id: 'TDD',
    name: '测试驱动开发',
    description: '先写测试，再写实现，确保代码质量',
    applicableScenarios: [
      '代码开发',
      '功能实现',
      '重构',
      '质量保证',
      '单元测试'
    ],
    intentTypes: [IntentType.GENERATE, IntentType.MODIFY],
    complexity: 'medium',
    phases: ['Red', 'Green', 'Refactor'],
    guidelines: '请采用测试驱动开发（TDD）：1. 先写失败的测试（Red）2. 写最小实现让测试通过（Green）3. 重构代码（Refactor）。确保每个功能都有测试覆盖。'
  },
  BDD: {
    id: 'BDD',
    name: '行为驱动开发',
    description: '从用户行为出发，用自然语言描述需求',
    applicableScenarios: [
      '需求分析',
      '功能设计',
      '用户故事',
      '验收测试',
      '协作开发'
    ],
    intentTypes: [IntentType.GENERATE, IntentType.ANALYZE],
    complexity: 'medium',
    phases: ['Given', 'When', 'Then'],
    guidelines: '请采用行为驱动开发（BDD）：用 Given-When-Then 格式描述用户行为。从用户视角出发，确保实现符合预期行为。'
  },
  DevOps: {
    id: 'DevOps',
    name: 'DevOps 流程',
    description: '开发与运维一体化，持续集成/持续部署',
    applicableScenarios: [
      'CI/CD',
      '自动化部署',
      '基础设施',
      '监控运维',
      '持续交付'
    ],
    intentTypes: [IntentType.GENERATE, IntentType.MODIFY],
    complexity: 'high',
    phases: ['Plan', 'Code', 'Build', 'Test', 'Release', 'Deploy', 'Operate', 'Monitor'],
    guidelines: '请采用 DevOps 流程：关注自动化、持续集成、持续部署。确保代码从开发到生产环境的全流程自动化。'
  },
  Lean: {
    id: 'Lean',
    name: '精益开发',
    description: '消除浪费，最大化价值，持续优化',
    applicableScenarios: [
      '流程优化',
      '效率提升',
      '价值最大化',
      '消除浪费',
      '持续改进'
    ],
    intentTypes: [IntentType.ANALYZE, IntentType.MODIFY],
    complexity: 'medium',
    phases: ['识别价值', '价值流分析', '流动', '拉动', '持续改进'],
    guidelines: '请采用精益开发方法：识别价值、分析价值流、消除浪费、持续改进。专注于最大化用户价值，减少不必要的步骤。'
  },
  'Six Sigma': {
    id: 'Six Sigma',
    name: '六西格玛',
    description: 'DMAIC 流程：Define、Measure、Analyze、Improve、Control',
    applicableScenarios: [
      '质量改进',
      '问题解决',
      '流程优化',
      '缺陷消除',
      '性能提升'
    ],
    intentTypes: [IntentType.ANALYZE, IntentType.MODIFY],
    complexity: 'high',
    phases: ['Define', 'Measure', 'Analyze', 'Improve', 'Control'],
    guidelines: '请采用六西格玛 DMAIC 流程：Define（定义问题）→ Measure（测量现状）→ Analyze（分析原因）→ Improve（改进方案）→ Control（控制效果）。'
  },
  'Design Thinking': {
    id: 'Design Thinking',
    name: '设计思维',
    description: 'Empathize、Define、Ideate、Prototype、Test',
    applicableScenarios: [
      '产品设计',
      '用户体验',
      '创新方案',
      '原型设计',
      '用户研究'
    ],
    intentTypes: [IntentType.GENERATE, IntentType.ANALYZE],
    complexity: 'medium',
    phases: ['Empathize', 'Define', 'Ideate', 'Prototype', 'Test'],
    guidelines: '请采用设计思维方法：Empathize（共情）→ Define（定义）→ Ideate（构思）→ Prototype（原型）→ Test（测试）。从用户需求出发，快速迭代原型。'
  }
};

/**
 * 场景特征
 */
export interface ScenarioFeatures {
  intentType: IntentType;
  message: string;
  complexity?: 'low' | 'medium' | 'high';
  hasFileContext?: boolean;
  isModification?: boolean;
  requiresExploration?: boolean;
  userProfile?: UserProfile;
  explicitMethodology?: string;
}

/**
 * 方法论选择结果
 */
export interface MethodologySelection {
  methodology: Methodology;
  confidence: number;
  reason: string;
  alternatives?: Methodology[];  // 备选方案
}

/**
 * 方法论选择器
 */
export class MethodologySelector {
  /**
   * 根据场景特征选择最合适的方法论
   */
  async selectMethodology(features: ScenarioFeatures): Promise<MethodologySelection> {
    // 1. 如果用户明确要求，直接使用
    if (features.explicitMethodology) {
      const methodology = METHODOLOGIES[features.explicitMethodology];
      if (methodology) {
        return {
          methodology,
          confidence: 1.0,
          reason: '用户明确要求的方法论',
          alternatives: []
        };
      }
    }

    // 2. 使用 LLM 进行智能选择
    try {
      const llmSelection = await this.selectByLLM(features);
      if (llmSelection && llmSelection.confidence > 0.7) {
        return llmSelection;
      }
    } catch (error: any) {
      logger.warn('methodology.selector', 'llm.selection.failed', 'LLM 选择失败，使用规则匹配', {
        error: error.message
      });
    }

    // 3. 降级到规则匹配
    return this.selectByRules(features);
  }

  /**
   * 使用 LLM 进行智能选择
   */
  private async selectByLLM(features: ScenarioFeatures): Promise<MethodologySelection | null> {
    const availableMethodologies = Object.values(METHODOLOGIES);
    const methodologyDescriptions = availableMethodologies.map(m => ({
      id: m.id,
      name: m.name,
      description: m.description,
      applicableScenarios: m.applicableScenarios,
      intentTypes: m.intentTypes,
      complexity: m.complexity
    }));

    const prompt = `你是一个方法论选择专家。根据场景特征，选择最合适的方法论。

## 场景特征
- 意图类型: ${features.intentType}
- 用户消息: "${features.message}"
- 任务复杂度: ${features.complexity || '未指定'}
- 是否有文件上下文: ${features.hasFileContext ? '是' : '否'}
- 是否修改操作: ${features.isModification ? '是' : '否'}
- 是否需要探索: ${features.requiresExploration ? '是' : '否'}

## 可用方法论
${methodologyDescriptions.map((m, idx) => `
${idx + 1}. **${m.name}** (${m.id})
   - 描述: ${m.description}
   - 适用场景: ${m.applicableScenarios.join(', ')}
   - 适用意图: ${m.intentTypes.join(', ')}
   - 适合复杂度: ${m.complexity}
`).join('\n')}

## 选择要求
1. 根据场景特征，选择最匹配的方法论
2. 考虑意图类型、任务复杂度、场景特征
3. 如果多个方法论都适用，选择最匹配的
4. 提供选择理由和置信度

## 输出格式（JSON）
{
  "methodologyId": "PDCA",
  "confidence": 0.85,
  "reason": "这是一个问题分析场景，需要持续改进，PDCA 循环最适合",
  "alternatives": [
    {"id": "5W2H", "reason": "也可以用于全面分析问题"},
    {"id": "Six Sigma", "reason": "适合质量改进场景"}
  ]
}

请直接输出 JSON，不要包含任何解释性文字。`;

    try {
      const ollamaClient = getOllamaClient();
      const response = await ollamaClient.chat({
        messages: [
          {
            role: 'system',
            content: '你是一个方法论选择专家，负责根据场景特征选择最合适的方法论。'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        stream: false,
        traceId: `methodology-selection-${Date.now()}`
      });

      // 解析 JSON
      const jsonMatch = response.message.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const methodology = METHODOLOGIES[parsed.methodologyId];
        
        if (methodology) {
          const alternatives = (parsed.alternatives || []).map((alt: any) => 
            METHODOLOGIES[alt.id]
          ).filter(Boolean);

          return {
            methodology,
            confidence: Math.max(0, Math.min(1, parsed.confidence || 0.7)),
            reason: parsed.reason || 'LLM 智能选择',
            alternatives
          };
        }
      }
    } catch (error: any) {
      logger.warn('methodology.selector', 'llm.parse.failed', 'LLM 响应解析失败', {
        error: error.message
      });
    }

    return null;
  }

  /**
   * 基于规则的选择（降级方案）
   */
  private selectByRules(features: ScenarioFeatures): MethodologySelection {
    const candidates: Array<{ methodology: Methodology; score: number }> = [];

    // 根据意图类型和场景特征评分
    for (const methodology of Object.values(METHODOLOGIES)) {
      let score = 0;

      // 意图类型匹配
      if (methodology.intentTypes.includes(features.intentType)) {
        score += 3;
      }

      // 复杂度匹配
      if (features.complexity) {
        if (methodology.complexity === features.complexity) {
          score += 2;
        } else if (
          (features.complexity === 'low' && methodology.complexity === 'medium') ||
          (features.complexity === 'high' && methodology.complexity === 'medium')
        ) {
          score += 1;
        }
      }

      // 场景关键词匹配
      const messageLower = features.message.toLowerCase();
      for (const scenario of methodology.applicableScenarios) {
        if (messageLower.includes(scenario.toLowerCase())) {
          score += 1;
        }
      }

      // 特殊场景匹配
      if (features.requiresExploration && methodology.id === '5W2H') {
        score += 2;
      }
      if (features.isModification && methodology.id === 'PDCA') {
        score += 2;
      }
      if (features.intentType === IntentType.GENERATE && methodology.id === 'TDD') {
        score += 1;
      }

      if (score > 0) {
        candidates.push({ methodology, score });
      }
    }

    // 按分数排序
    candidates.sort((a, b) => b.score - a.score);

    if (candidates.length === 0) {
      // 默认使用 PDCA
      return {
        methodology: METHODOLOGIES.PDCA,
        confidence: 0.5,
        reason: '未找到匹配的方法论，使用默认的 PDCA',
        alternatives: []
      };
    }

    const selected = candidates[0];
    const alternatives = candidates.slice(1, 3).map(c => c.methodology);

    return {
      methodology: selected.methodology,
      confidence: Math.min(0.9, 0.5 + selected.score * 0.1),
      reason: `规则匹配：得分 ${selected.score}`,
      alternatives
    };
  }

  /**
   * 获取方法论的详细指南
   */
  getMethodologyGuidelines(methodologyId: string): string {
    const methodology = METHODOLOGIES[methodologyId];
    if (!methodology) {
      return '';
    }

    let guidelines = `\n\n## 使用的方法论: ${methodology.name}\n\n`;
    guidelines += `**描述**: ${methodology.description}\n\n`;
    guidelines += `**适用场景**: ${methodology.applicableScenarios.join('、')}\n\n`;
    guidelines += `**执行阶段**: ${methodology.phases.join(' → ')}\n\n`;
    guidelines += `**使用指南**:\n${methodology.guidelines}\n\n`;

    return guidelines;
  }

  /**
   * 获取所有可用方法论
   */
  getAllMethodologies(): Methodology[] {
    return Object.values(METHODOLOGIES);
  }
}

/**
 * 全局方法论选择器实例
 */
export const methodologySelector = new MethodologySelector();

