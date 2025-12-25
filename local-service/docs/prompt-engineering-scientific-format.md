# 提示词工程：是否有固定的科学格式？

## 问题

**用户问题**：提示词工程是否有固定的科学格式？

**核心思考**：
- 提示词工程是否有标准化的方法论？
- 是否有科学的结构和格式？
- 如何评估提示词的质量？

## 提示词工程的理论基础

### 1. 提示词工程的定义

**提示词工程（Prompt Engineering）**是设计和优化输入给大语言模型的文本，以引导模型产生期望输出的技术。

### 2. 提示词工程的核心原则

虽然没有完全固定的格式，但有一些**科学的原则和最佳实践**：

#### 原则1：清晰性（Clarity）
- 明确表达意图
- 避免歧义
- 使用精确的术语

#### 原则2：结构化（Structure）
- 使用清晰的层次结构
- 使用分隔符和标记
- 组织信息逻辑清晰

#### 原则3：上下文丰富性（Context Richness）
- 提供足够的上下文信息
- 包含相关背景知识
- 提供示例和参考

#### 原则4：指令明确性（Explicit Instructions）
- 明确说明期望的输出格式
- 明确说明禁止的行为
- 明确说明约束条件

#### 原则5：迭代优化（Iterative Refinement）
- 基于反馈不断优化
- 测试和验证效果
- 持续改进

## 提示词工程的结构化模式

### 模式1：CRISPE 框架（学术研究）

**CRISPE** 是一个结构化的提示词框架：

- **C**apacity and Role（能力和角色）：定义模型的角色
- **R**equest（请求）：明确说明任务
- **I**nstructions（指令）：详细的操作步骤
- **S**tyle（风格）：期望的输出风格
- **P**ersona（人设）：期望的人格特征
- **E**xperiments（实验）：测试和验证

**示例**：
```
你是一个专业的代码审查专家（Role）。
请审查以下代码（Request），
按照以下步骤进行（Instructions）：
1. 检查代码质量
2. 识别潜在问题
3. 提供改进建议
使用专业但友好的语气（Style），
像一个经验丰富的导师（Persona）。
```

### 模式2：BROKE 框架（实用框架）

- **B**ackground（背景）：提供背景信息
- **R**ole（角色）：定义角色
- **O**bjective（目标）：明确目标
- **K**ey Constraints（关键约束）：列出约束条件
- **E**xamples（示例）：提供示例

### 模式3：RTF 框架（简化框架）

- **R**ole（角色）
- **T**ask（任务）
- **F**ormat（格式）

### 模式4：Chain-of-Thought（思维链）

- 引导模型逐步思考
- 使用"让我们一步步思考"等引导词
- 分解复杂问题为简单步骤

## 当前系统的提示词结构分析

### 当前结构（`prompts/prompts.yaml`）

```yaml
default:
  role: "你是 AI Coding VS Code 插件的助手"
  rules:
    - "意图分流规则"
    - "CodeGen 规则"
    - "Asking 规则"
  constraints:
    - "强制规则"
    - "路径规范"
  examples:
    - "完整示例"
```

### 结构特点

**优点**：
1. ✅ 有清晰的角色定义
2. ✅ 有明确的规则分类
3. ✅ 有约束条件说明
4. ✅ 有示例参考

**问题**：
1. ❌ 结构不够标准化
2. ❌ 缺乏明确的背景信息
3. ❌ 指令不够层次化
4. ❌ 缺乏验证和测试机制

## 科学的提示词结构设计

### 标准化的提示词结构

基于 CRISPE 和 BROKE 框架，建议采用以下结构：

```yaml
prompt_template:
  # 1. 背景信息（Background）
  background: |
    当前工作区：{workspace_root}
    项目类型：{project_type}
    技术栈：{tech_stack}
  
  # 2. 角色定义（Role）
  role: |
    你是 AI Coding VS Code 插件的助手。
    你的职责是帮助用户进行代码生成、修改、分析和查询。
  
  # 3. 目标（Objective）
  objective: |
    根据用户的意图，提供准确、有用的代码或信息。
  
  # 4. 指令（Instructions）
  instructions:
    - section: "意图识别"
      steps:
        - "首先识别用户的意图类型（CodeGen/Modify/Query/Analyze）"
        - "根据意图类型选择相应的处理流程"
    
    - section: "代码生成"
      steps:
        - "理解用户需求"
        - "分析项目结构"
        - "生成符合规范的代码"
        - "应用代码变更"
  
  # 5. 约束条件（Constraints）
  constraints:
    - type: "格式约束"
      rules:
        - "必须使用 Git diff 格式"
        - "路径必须使用相对路径"
    
    - type: "行为约束"
      rules:
        - "禁止输出工具调用 JSON"
        - "禁止生成不安全的代码"
  
  # 6. 示例（Examples）
  examples:
    - scenario: "代码生成"
      input: "添加登录功能"
      output: |
        需求分析：...
        语言：Python
        文件：src/auth/login.py
        ```diff
        ...
        ```
  
  # 7. 工具和上下文（Tools & Context）
  tools:
    available: "{tools_list}"
    usage: "你可以根据需要使用以下工具"
  
  context:
    workspace: "{workspace_info}"
    history: "{conversation_history}"
    user_profile: "{user_profile}"
```

## 提示词工程的最佳实践

### 1. 分层结构

**原则**：从宏观到微观，从抽象到具体

```
系统级提示词（System Prompt）
  ├── 角色定义
  ├── 核心原则
  └── 全局约束
       │
       ├── 意图级提示词（Intent-Specific Prompt）
       │    ├── CodeGen 规则
       │    ├── Modify 规则
       │    └── Query 规则
       │
       └── 上下文注入（Context Injection）
            ├── 工作区信息
            ├── 对话历史
            └── 用户画像
```

### 2. 模块化设计

**原则**：将提示词拆分为可复用的模块

```yaml
modules:
  role_definition: |
    你是 AI Coding VS Code 插件的助手。
  
  codegen_rules: |
    - 使用 Git diff 格式
    - 必须调用 apply_code_changes
  
  asking_rules: |
    - 使用自然语言回答
    - 禁止输出 diff 格式
  
  constraints: |
    - 路径必须使用相对路径
    - 禁止输出工具调用 JSON

# 组合使用
default:
  - {role_definition}
  - {codegen_rules}  # 根据意图动态选择
  - {constraints}
```

### 3. 动态注入

**原则**：根据上下文动态调整提示词

```typescript
function buildPrompt(
  intent: IntentType,
  context: Context,
  userProfile: UserProfile
): string {
  // 1. 基础提示词
  let prompt = basePrompt;
  
  // 2. 根据意图添加特定规则
  if (intent === IntentType.GENERATE) {
    prompt += codegenRules;
  } else if (intent === IntentType.QUERY) {
    prompt += askingRules;
  }
  
  // 3. 注入上下文
  prompt += injectContext(context);
  
  // 4. 注入用户画像
  prompt += injectUserProfile(userProfile);
  
  // 5. 注入工具推荐（基于行为习惯）
  prompt += injectToolRecommendations(userProfile);
  
  return prompt;
}
```

### 4. 可测试性

**原则**：提示词应该可测试、可验证

```typescript
interface PromptTestCase {
  input: string;
  expectedIntent: IntentType;
  expectedTools?: string[];
  expectedFormat?: 'diff' | 'natural';
  expectedBehavior?: string[];
}

const testCases: PromptTestCase[] = [
  {
    input: "添加登录功能",
    expectedIntent: IntentType.GENERATE,
    expectedTools: ['list_files', 'read_file', 'apply_code_changes'],
    expectedFormat: 'diff',
    expectedBehavior: ['先探索项目', '检查数据库配置', '生成代码']
  }
];

// 测试提示词效果
async function testPrompt(prompt: string, testCases: PromptTestCase[]) {
  for (const testCase of testCases) {
    const result = await llm.chat({ messages: [{ role: 'user', content: testCase.input }] });
    // 验证结果是否符合预期
  }
}
```

## 提示词质量评估标准

### 1. 清晰度（Clarity Score）

- 意图是否明确？
- 指令是否清晰？
- 是否有歧义？

### 2. 完整性（Completeness Score）

- 是否包含所有必要信息？
- 是否覆盖所有场景？
- 是否有遗漏？

### 3. 一致性（Consistency Score）

- 规则是否一致？
- 格式是否统一？
- 术语是否一致？

### 4. 有效性（Effectiveness Score）

- 是否达到预期效果？
- 是否减少错误输出？
- 是否提高用户满意度？

### 5. 可维护性（Maintainability Score）

- 是否易于修改？
- 是否易于扩展？
- 是否易于测试？

## 当前系统的优化建议

### 1. 采用标准化的结构

**建议**：采用 CRISPE 或 BROKE 框架

```yaml
# 当前结构（不够标准化）
default:
  role: "..."
  rules: [...]
  constraints: [...]

# 优化后结构（标准化）
default:
  background: |
    工作区：{workspace_root}
    项目：{project_info}
  
  role: |
    你是 AI Coding VS Code 插件的助手。
  
  objective: |
    根据用户意图，提供准确的代码或信息。
  
  instructions:
    - section: "意图识别"
      steps: [...]
    - section: "代码生成"
      steps: [...]
  
  constraints:
    - type: "格式约束"
      rules: [...]
  
  examples:
    - scenario: "代码生成"
      input: "..."
      output: "..."
```

### 2. 模块化设计

**建议**：将提示词拆分为可复用的模块

```yaml
modules:
  role: |
    你是 AI Coding VS Code 插件的助手。
  
  codegen_workflow: |
    1. 理解需求
    2. 探索项目
    3. 生成代码
    4. 应用变更
  
  asking_workflow: |
    1. 理解问题
    2. 使用工具探索（如需要）
    3. 提供答案

# 组合使用
default:
  - {modules.role}
  - {modules.codegen_workflow}  # 根据意图动态选择
```

### 3. 动态注入机制

**建议**：根据上下文动态调整提示词

```typescript
class PromptBuilder {
  buildPrompt(
    intent: IntentType,
    context: Context,
    userProfile: UserProfile
  ): string {
    // 1. 加载基础模板
    const template = this.loadTemplate('default');
    
    // 2. 根据意图选择规则模块
    const rulesModule = this.selectRulesModule(intent);
    
    // 3. 注入上下文
    const contextInfo = this.buildContextInfo(context);
    
    // 4. 注入用户行为习惯（仅供参考）
    const behaviorHints = this.buildBehaviorHints(userProfile);
    
    // 5. 组合提示词
    return this.combine(
      template,
      rulesModule,
      contextInfo,
      behaviorHints
    );
  }
}
```

### 4. 测试和验证机制

**建议**：建立提示词测试框架

```typescript
class PromptTester {
  async testPrompt(
    prompt: string,
    testCases: PromptTestCase[]
  ): Promise<TestResult> {
    const results: TestResult[] = [];
    
    for (const testCase of testCases) {
      const result = await this.runTestCase(prompt, testCase);
      results.push(result);
    }
    
    return {
      passRate: results.filter(r => r.passed).length / results.length,
      details: results
    };
  }
}
```

## 总结

### 是否有固定的科学格式？

**答案**：**没有完全固定的格式，但有科学的原则和最佳实践**

### 核心原则

1. **清晰性**：明确表达意图
2. **结构化**：使用清晰的层次结构
3. **上下文丰富性**：提供足够的上下文
4. **指令明确性**：明确说明期望和约束
5. **迭代优化**：基于反馈持续改进

### 推荐的结构化框架

1. **CRISPE 框架**：Capacity, Request, Instructions, Style, Persona, Experiments
2. **BROKE 框架**：Background, Role, Objective, Key Constraints, Examples
3. **RTF 框架**：Role, Task, Format

### 当前系统的优化方向

1. **标准化结构**：采用 CRISPE 或 BROKE 框架
2. **模块化设计**：将提示词拆分为可复用模块
3. **动态注入**：根据上下文动态调整
4. **测试验证**：建立测试框架

### 关键洞察

**提示词工程不是固定的格式，而是科学的方法论**：
- 有原则，但可以灵活应用
- 有结构，但可以动态调整
- 有最佳实践，但需要持续优化

**最重要的是**：
- 理解用户需求
- 提供清晰的指令
- 给予足够的上下文
- 持续测试和优化

