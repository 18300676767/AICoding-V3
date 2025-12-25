/**
 * 意图识别模块
 * 用于判断用户问题的意图类型，以便动态调整提示词约束
 */

export enum IntentType {
  /** 查询信息：询问项目信息、文件数量、路径等 */
  QUERY = 'query',
  /** 分析问题：代码审查、问题诊断、架构分析等 */
  ANALYZE = 'analyze',
  /** 生成代码：创建新文件、添加功能、实现需求等 */
  GENERATE = 'generate',
  /** 修改代码：修改现有文件、重构、优化等 */
  MODIFY = 'modify',
  /** 其他：无法明确分类的通用对话 */
  OTHER = 'other'
}

export interface IntentResult {
  type: IntentType;
  confidence: number; // 0-1 之间的置信度
  reason?: string; // 判断理由（用于调试）
}

/**
 * 意图检测器
 * 使用规则匹配进行快速意图识别
 */
export class IntentDetector {
  // 查询类关键词
  private readonly queryKeywords = [
    '是什么', '有多少', '在哪里', '路径', '项目', '文件数量', '代码行数',
    '依赖', '技术栈', '语言', '框架', '版本', '配置', '有哪些', '有什么',
    'what', 'where', 'how many', 'which', 'path', 'project', 'files',
    'dependencies', 'stack', 'language', 'framework', 'version', 'what are', 'what is'
  ];

  // 分析类关键词
  private readonly analyzeKeywords = [
    '分析', '审查', '检查', '诊断', '问题', '错误', 'bug', '优化建议',
    '发现', '找出', '识别', '定位', '有哪些bug', '有什么问题', '有什么错误',
    'review', 'analyze', 'check', 'diagnose', 'issue', 'error', 'problem',
    'find', 'identify', 'discover', 'detect', 'locate',
    'architecture', 'structure', 'design'
  ];

  // 生成类关键词
  private readonly generateKeywords = [
    '生成', '创建', '新建', '添加', '实现', '开发', '编写',
    'generate', 'create', 'new', 'add', 'implement', 'develop', 'write',
    'build', 'make'
  ];

  // 修改类关键词
  private readonly modifyKeywords = [
    '修改', '更新', '改变', '调整', '重构', '优化', '改进',
    'modify', 'update', 'change', 'adjust', 'refactor', 'optimize', 'improve',
    'fix', 'repair'
  ];

  /**
   * 检测用户消息的意图
   */
  detect(message: string): IntentResult {
    if (!message || typeof message !== 'string') {
      return {
        type: IntentType.OTHER,
        confidence: 0,
        reason: '消息为空或格式不正确'
      };
    }

    const normalizedMessage = message.toLowerCase().trim();

    // 计算各类意图的匹配分数
    const scores: Record<IntentType, number> = {
      [IntentType.QUERY]: this.calculateScore(normalizedMessage, this.queryKeywords),
      [IntentType.ANALYZE]: this.calculateScore(normalizedMessage, this.analyzeKeywords),
      [IntentType.GENERATE]: this.calculateScore(normalizedMessage, this.generateKeywords),
      [IntentType.MODIFY]: this.calculateScore(normalizedMessage, this.modifyKeywords),
      [IntentType.OTHER]: 0
    };

    // 查找最高分
    let maxScore = 0;
    let maxIntent: IntentType = IntentType.OTHER;

    for (const [intent, score] of Object.entries(scores) as [IntentType, number][]) {
      if (score > maxScore) {
        maxScore = score;
        maxIntent = intent;
      }
    }

    // 计算置信度（基于最高分和次高分的差距）
    const sortedScores = Object.values(scores).sort((a, b) => b - a);
    const confidence = sortedScores[0] > 0 
      ? Math.min(1, sortedScores[0] / (sortedScores[0] + sortedScores[1] + 0.1))
      : 0.3; // 如果没有匹配，给一个较低的置信度

    // 如果最高分太低，归类为 OTHER
    if (maxScore < 0.1) {
      maxIntent = IntentType.OTHER;
    }

    return {
      type: maxIntent,
      confidence,
      reason: `匹配分数: ${maxScore.toFixed(2)}, 置信度: ${confidence.toFixed(2)}`
    };
  }

  /**
   * 计算消息与关键词列表的匹配分数
   */
  private calculateScore(message: string, keywords: string[]): number {
    let score = 0;
    for (const keyword of keywords) {
      if (message.includes(keyword)) {
        // 完全匹配权重更高
        if (message === keyword || message.startsWith(keyword + ' ') || message.endsWith(' ' + keyword)) {
          score += 2;
        } else {
          score += 1;
        }
      }
    }
    // 归一化到 0-1 范围（简单处理）
    return Math.min(1, score / 3);
  }

  /**
   * 判断是否需要代码输出（diff/代码块）
   */
  requiresCodeOutput(intent: IntentType): boolean {
    return intent === IntentType.GENERATE || intent === IntentType.MODIFY;
  }
}

// 导出单例
export const intentDetector = new IntentDetector();

