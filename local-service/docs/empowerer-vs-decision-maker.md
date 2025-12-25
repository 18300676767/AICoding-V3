# 赋能者 vs 决策者：系统设计理念转变

## 核心理念

**从"决策者"到"赋能者"的转变**：
- **决策者模式**：系统硬性规定LLM应该做什么，不应该做什么
- **赋能者模式**：系统提供丰富的工具和上下文，让LLM自主决策

## 当前系统的"决策者"特征

### 1. 硬编码的规则和约束

**问题位置**：
- `prompts/prompts.yaml`：大量硬编码的规则（"必须"、"禁止"、"绝对不要"）
- `src/modules/tools/chain/llmTaskChainBuilder.ts`：硬编码的任务链构建规则
- `src/server.ts`：硬编码的可行性分析触发条件

**问题**：
- 系统替LLM做决策，限制了LLM的自主性
- 规则难以覆盖所有场景
- 新场景需要修改代码，不够灵活

### 2. 固定的流程和步骤

**问题位置**：
- `src/server.ts` 第1001-1039行：固定的"从0到1"流程
- `src/modules/tools/chain/llmTaskChainBuilder.ts` 第127-146行：固定的任务链构建规则

**问题**：
- 强制LLM按照固定流程执行
- 无法根据具体情况灵活调整
- 忽略了用户的行为习惯和偏好

### 3. 缺乏用户行为学习

**当前状态**：
- `src/modules/user/behaviorAnalyzer.ts`：有行为分析，但主要用于方法论选择
- 没有基于行为习惯的工具推荐
- 没有基于行为习惯的流程调整

**问题**：
- 无法学习用户的偏好和工作习惯
- 无法预测用户的预期
- 无法个性化服务

## "赋能者"模式设计

### 核心理念

**提供丰富的工具和上下文，让LLM自主决策，而不是系统硬性规定**

### 设计原则

1. **工具丰富性**：提供尽可能多的工具，覆盖各种场景
2. **上下文丰富性**：提供项目信息、历史行为、用户偏好等丰富上下文
3. **自主决策**：让LLM根据上下文自主选择工具和执行流程
4. **行为学习**：根据用户行为习惯，智能推荐和调整

## 具体设计

### 1. 工具注册中心（已实现，需要增强）

**当前状态**：
- `src/modules/tools/registry.ts`：工具注册中心已实现
- 工具定义包含：name、description、parameters

**增强方向**：
- 添加工具标签（tags）：`['database', 'file', 'analysis', 'generation']`
- 添加工具使用场景（scenarios）：`['login', 'order', 'user_management']`
- 添加工具依赖关系（dependencies）：`['database_config', 'orm_framework']`
- 添加工具推荐权重（recommendationWeight）：基于用户行为习惯动态调整

### 2. 用户行为学习系统（需要增强）

**当前状态**：
- `src/modules/user/behaviorAnalyzer.ts`：有基础的行为分析
- 主要用于方法论选择

**增强方向**：
- **工具使用习惯**：记录用户在不同场景下使用的工具
- **工作流程习惯**：记录用户的工作流程偏好
- **问题解决模式**：记录用户的问题解决模式
- **预期预测**：基于历史行为，预测用户的预期

**数据结构**：
```typescript
interface UserBehaviorProfile {
  // 工具使用习惯
  toolUsagePatterns: {
    [scenario: string]: {
      [toolName: string]: {
        count: number;
        successRate: number;
        avgTime: number;
        lastUsed: Date;
      }
    }
  };
  
  // 工作流程习惯
  workflowPatterns: {
    [intentType: string]: {
      preferredTools: string[];
      preferredOrder: string[];
      skipSteps: string[];
    }
  };
  
  // 问题解决模式
  problemSolvingPatterns: {
    [problemType: string]: {
      approach: 'explore_first' | 'direct_solution' | 'iterative';
      tools: string[];
      avgSteps: number;
    }
  };
  
  // 预期预测
  expectationPredictions: {
    [scenario: string]: {
      expectedTools: string[];
      expectedOutcome: string;
      confidence: number;
    }
  };
}
```

### 3. 智能工具推荐系统（需要创建）

**设计**：
```typescript
class IntelligentToolRecommender {
  /**
   * 基于用户行为习惯，智能推荐工具
   */
  recommendTools(
    message: string,
    intent: IntentType,
    userBehavior: UserBehaviorProfile,
    context: any
  ): ToolRecommendation[] {
    // 1. 分析用户预期（基于历史行为）
    const expectedOutcome = this.predictUserExpectation(
      message,
      intent,
      userBehavior
    );
    
    // 2. 基于预期推荐工具
    const recommendedTools = this.recommendToolsByExpectation(
      expectedOutcome,
      userBehavior
    );
    
    // 3. 基于用户习惯调整推荐权重
    const adjustedTools = this.adjustByUserHabits(
      recommendedTools,
      userBehavior
    );
    
    return adjustedTools;
  }
  
  /**
   * 预测用户预期
   */
  private predictUserExpectation(
    message: string,
    intent: IntentType,
    userBehavior: UserBehaviorProfile
  ): ExpectedOutcome {
    // 基于历史行为模式，预测用户预期
    // 例如：用户之前做登录功能时，总是先检查数据库配置
    // 那么这次做类似功能时，也应该先检查数据库配置
  }
}
```

### 4. 上下文增强系统（需要增强）

**当前状态**：
- `src/modules/context/contextBuilder.ts`：有基础的上下文构建
- 包含：工作区信息、对话历史、项目信息

**增强方向**：
- **用户行为上下文**：注入用户的历史行为模式
- **工具使用历史**：注入用户在不同场景下的工具使用历史
- **预期上下文**：注入基于行为习惯预测的用户预期
- **推荐工具列表**：基于行为习惯推荐的工具列表（不强制，只是推荐）

**示例**：
```typescript
// 在 contextBuilder.ts 中
buildContext(...) {
  // ... 现有上下文 ...
  
  // 添加用户行为上下文
  if (userBehavior) {
    context += `\n## 用户行为习惯（仅供参考，你可以自主决策）\n`;
    context += `- 在类似场景下，用户通常使用以下工具：${userBehavior.toolUsagePatterns[scenario]}\n`;
    context += `- 用户偏好的工作流程：${userBehavior.workflowPatterns[intentType]}\n`;
    context += `- 基于历史行为，用户可能期望：${userBehavior.expectationPredictions[scenario]}\n`;
    context += `\n**注意**：这些只是参考信息，你可以根据具体情况自主决策，不必严格遵循。\n`;
  }
  
  // 添加工具推荐（不强制）
  if (recommendedTools.length > 0) {
    context += `\n## 工具推荐（基于你的行为习惯，仅供参考）\n`;
    context += `系统根据你的历史行为，推荐以下工具：\n`;
    recommendedTools.forEach(tool => {
      context += `- **${tool.name}**：${tool.description}（推荐理由：${tool.reason}）\n`;
    });
    context += `\n**注意**：这些只是推荐，你可以根据具体情况自主选择工具，不必严格遵循推荐。\n`;
  }
}
```

### 5. 提示词优化：从"必须"到"建议"

**当前提示词**（决策者模式）：
```yaml
- **必须**先使用工具探索项目结构
- **必须**读取关键配置文件
- **绝对禁止**输出任何工具调用相关的 JSON 格式
```

**优化后提示词**（赋能者模式）：
```yaml
- **建议**先使用工具探索项目结构（如果你认为有必要）
- **建议**读取关键配置文件（如果你认为有必要）
- **工具调用通过 Function Calling API 执行**，你可以在需要时自主选择工具
- **系统不会解析文本中的 JSON 工具调用**，所以请不要在文本中输出工具调用 JSON
```

**关键转变**：
- 从"必须"改为"建议"
- 从"绝对禁止"改为"说明原因"
- 从"强制流程"改为"推荐流程"
- 强调"自主决策"和"根据具体情况"

## 实现方案

### 阶段1：增强用户行为学习

1. **扩展行为分析**：
   - 记录工具使用历史
   - 记录工作流程模式
   - 记录问题解决模式

2. **行为模式识别**：
   - 识别用户的工具使用模式
   - 识别用户的工作流程偏好
   - 识别用户的问题解决习惯

### 阶段2：智能工具推荐

1. **基于行为的工具推荐**：
   - 根据历史行为推荐工具
   - 根据场景相似度推荐工具
   - 根据用户偏好调整推荐权重

2. **预期预测**：
   - 基于历史行为预测用户预期
   - 基于场景相似度预测用户预期

### 阶段3：提示词优化

1. **从"必须"到"建议"**：
   - 将硬性规则改为建议
   - 说明原因，让LLM理解
   - 强调自主决策

2. **上下文增强**：
   - 注入用户行为习惯
   - 注入工具推荐（不强制）
   - 注入预期预测

### 阶段4：工具丰富性

1. **扩展工具集**：
   - 添加更多工具，覆盖更多场景
   - 添加工具标签和场景关联
   - 添加工具依赖关系

2. **工具自主选择**：
   - 让LLM根据工具描述自主选择
   - 不强制使用特定工具
   - 支持工具组合使用

## 预期效果

### 赋能者模式的优势

1. **灵活性**：
   - LLM可以根据具体情况自主决策
   - 不受硬性规则限制
   - 可以适应新场景

2. **个性化**：
   - 根据用户行为习惯调整
   - 学习用户的偏好
   - 预测用户的预期

3. **可扩展性**：
   - 添加新工具不需要修改规则
   - 新场景自动适应
   - 系统自我进化

4. **用户满意度**：
   - 系统理解用户的习惯
   - 系统预测用户的预期
   - 系统提供个性化服务

## 总结

**核心理念转变**：
- **从"决策者"到"赋能者"**：系统提供工具和上下文，让LLM自主决策
- **从"硬性规则"到"智能推荐"**：系统提供建议，但不强制
- **从"固定流程"到"灵活适应"**：系统学习用户习惯，灵活调整

**关键设计**：
1. 丰富的工具集：提供尽可能多的工具
2. 用户行为学习：学习用户的习惯和偏好
3. 智能推荐：基于行为习惯推荐工具和流程
4. 上下文增强：提供丰富的上下文信息
5. 自主决策：让LLM根据上下文自主决策

**实现路径**：
1. 增强用户行为学习系统
2. 创建智能工具推荐系统
3. 优化提示词（从"必须"到"建议"）
4. 扩展工具集和工具描述

这样，系统就真正成为了"赋能者"，而不是"决策者"。

