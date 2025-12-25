/**
 * 用户画像模块
 * 用于存储和分析用户的性格、行为、偏好、擅长等维度
 */

export interface UserProfile {
  // 基础信息
  userId?: string;
  workspaceRoot?: string;
  
  // 性格维度
  personality?: {
    communicationStyle?: 'direct' | 'detailed' | 'concise' | 'collaborative';
    problemSolvingApproach?: 'systematic' | 'exploratory' | 'pragmatic' | 'theoretical';
    riskTolerance?: 'conservative' | 'moderate' | 'aggressive';
  };
  
  // 行为偏好
  behavior?: {
    preferredMethodology?: 'PDCA' | '5W2H' | 'Agile' | 'Waterfall' | 'custom';
    codeStyle?: 'functional' | 'OOP' | 'procedural' | 'mixed';
    documentationPreference?: 'minimal' | 'moderate' | 'comprehensive';
    testingApproach?: 'TDD' | 'BDD' | 'manual' | 'mixed';
  };
  
  // 技术擅长
  expertise?: {
    languages?: string[];
    frameworks?: string[];
    domains?: string[];
    experienceLevel?: 'junior' | 'mid' | 'senior' | 'expert';
  };
  
  // 偏好设置
  preferences?: {
    responseLength?: 'brief' | 'moderate' | 'detailed';
    explanationDepth?: 'surface' | 'moderate' | 'deep';
    examplePreference?: 'minimal' | 'moderate' | 'extensive';
    toolUsagePreference?: 'automatic' | 'suggested' | 'manual';
  };
  
  // 历史交互模式
  interactionPatterns?: {
    commonIntents?: string[];
    preferredTools?: string[];
    typicalWorkflow?: string[];
  };
  
  // 元数据
  metadata?: {
    lastUpdated?: string;
    interactionCount?: number;
    learningRate?: number; // 0-1，用户学习新概念的速度
  };
}

/**
 * 用户画像管理器
 */
export class UserProfileManager {
  private profiles: Map<string, UserProfile> = new Map();
  
  /**
   * 获取用户画像（如果不存在则创建默认画像）
   */
  getUserProfile(workspaceRoot: string): UserProfile {
    const key = workspaceRoot || 'default';
    if (!this.profiles.has(key)) {
      this.profiles.set(key, this.createDefaultProfile(workspaceRoot));
    }
    return this.profiles.get(key)!;
  }
  
  /**
   * 更新用户画像
   */
  updateUserProfile(workspaceRoot: string, updates: Partial<UserProfile>): void {
    const profile = this.getUserProfile(workspaceRoot);
    Object.assign(profile, updates);
    if (profile.metadata) {
      profile.metadata.lastUpdated = new Date().toISOString();
      profile.metadata.interactionCount = (profile.metadata.interactionCount || 0) + 1;
    }
  }
  
  /**
   * 从交互历史中学习用户偏好
   */
  learnFromInteraction(
    workspaceRoot: string,
    interaction: {
      intent?: string;
      toolsUsed?: string[];
      userSatisfaction?: number; // 0-1
      responseTime?: number;
    }
  ): void {
    const profile = this.getUserProfile(workspaceRoot);
    
    // 更新交互模式
    if (!profile.interactionPatterns) {
      profile.interactionPatterns = {};
    }
    
    if (interaction.intent) {
      if (!profile.interactionPatterns) {
        profile.interactionPatterns = {};
      }
      if (!profile.interactionPatterns.commonIntents) {
        profile.interactionPatterns.commonIntents = [];
      }
      if (!profile.interactionPatterns.commonIntents.includes(interaction.intent)) {
        profile.interactionPatterns.commonIntents.push(interaction.intent);
      }
    }
    
    if (interaction.toolsUsed) {
      if (!profile.interactionPatterns) {
        profile.interactionPatterns = {};
      }
      if (!profile.interactionPatterns.preferredTools) {
        profile.interactionPatterns.preferredTools = [];
      }
      interaction.toolsUsed.forEach(tool => {
        if (!profile.interactionPatterns!.preferredTools!.includes(tool)) {
          profile.interactionPatterns!.preferredTools!.push(tool);
        }
      });
    }
  }
  
  /**
   * 创建默认用户画像
   */
  private createDefaultProfile(workspaceRoot?: string): UserProfile {
    return {
      workspaceRoot,
      personality: {
        communicationStyle: 'direct',
        problemSolvingApproach: 'systematic',
        riskTolerance: 'moderate'
      },
      behavior: {
        preferredMethodology: 'PDCA',
        codeStyle: 'mixed',
        documentationPreference: 'moderate',
        testingApproach: 'mixed'
      },
      preferences: {
        responseLength: 'moderate',
        explanationDepth: 'moderate',
        examplePreference: 'moderate',
        toolUsagePreference: 'automatic'
      },
      metadata: {
        lastUpdated: new Date().toISOString(),
        interactionCount: 0,
        learningRate: 0.5
      }
    };
  }
  
  /**
   * 将用户画像转换为提示词片段
   */
  toPromptContext(profile: UserProfile): string {
    const parts: string[] = [];
    
    if (profile.personality) {
      parts.push(`## 用户沟通风格
- 沟通方式: ${profile.personality.communicationStyle}
- 问题解决方式: ${profile.personality.problemSolvingApproach}
- 风险承受度: ${profile.personality.riskTolerance}`);
    }
    
    if (profile.behavior) {
      parts.push(`## 用户工作方法
- 偏好方法论: ${profile.behavior.preferredMethodology || 'PDCA'}
- 代码风格: ${profile.behavior.codeStyle}
- 文档偏好: ${profile.behavior.documentationPreference}
- 测试方法: ${profile.behavior.testingApproach}`);
    }
    
    if (profile.expertise) {
      parts.push(`## 用户技术背景
- 擅长语言: ${profile.expertise.languages?.join(', ') || '未知'}
- 经验水平: ${profile.expertise.experienceLevel || '未知'}`);
    }
    
    if (profile.preferences) {
      parts.push(`## 用户偏好
- 回答长度: ${profile.preferences.responseLength}
- 解释深度: ${profile.preferences.explanationDepth}
- 示例偏好: ${profile.preferences.examplePreference}
- 工具使用: ${profile.preferences.toolUsagePreference}`);
    }
    
    if (profile.interactionPatterns?.commonIntents) {
      parts.push(`## 用户常见意图
${profile.interactionPatterns.commonIntents.join(', ')}`);
    }
    
    return parts.join('\n\n');
  }
}

/**
 * 获取当前登录用户ID（从扩展端获取）
 * 这里暂时使用固定用户，后续可以通过 API 获取
 */
export function getCurrentUserId(): string {
  // 从环境变量或配置中获取当前用户ID
  return process.env.CURRENT_USER_ID || '18300676767';
}

export const userProfileManager = new UserProfileManager();

