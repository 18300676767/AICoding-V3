# 可行性分析触发机制设计

## 问题

用户提出了一个关键问题：可行性分析是否应该针对所有问题，还是只针对特定类型的问题？

**例子**：
- "需要增加登录功能" → 需要可行性分析（数据库、认证框架等）
- "删除xxx文件" → 不需要可行性分析（简单文件操作）

## 设计原则

### 1. 智能触发机制

可行性分析应该**根据问题的复杂度和依赖关系**智能触发，而不是对所有问题都执行。

### 2. 分类判断

根据问题的类型和复杂度，决定是否需要可行性分析：

#### 需要可行性分析的问题类型

**A. 需要基础设施的功能**：
- 数据库相关：登录、用户管理、订单管理等
- 外部服务集成：支付、邮件、短信等
- 认证授权：JWT、OAuth、Session 等
- 文件存储：上传、下载、云存储等

**B. 需要特定框架/库的功能**：
- 需要特定 ORM 框架
- 需要特定认证框架
- 需要特定 UI 框架

**C. 需要修改现有架构的功能**：
- 添加新的架构层
- 修改现有架构模式
- 集成新的技术栈

#### 不需要可行性分析的问题类型

**A. 简单文件操作**：
- 删除文件：`删除xxx文件`
- 重命名文件：`将xxx重命名为yyy`
- 移动文件：`将xxx移动到yyy目录`

**B. 简单代码修改**：
- 添加函数：`添加一个计算函数`
- 修改变量：`将xxx改为yyy`
- 修复bug：`修复xxx函数的bug`

**C. 查询类问题**：
- 代码理解：`这个文件是做什么的`
- 功能查询：`项目有哪些功能`
- 代码分析：`分析xxx模块的结构`

**D. 纯文本生成**：
- 文档生成：`生成README`
- 注释添加：`为xxx函数添加注释`

## 智能触发机制设计

### 方案1：基于意图类型和关键词的智能判断

```typescript
interface FeasibilityCheckTrigger {
  requiresFeasibilityAnalysis(
    intent: IntentType,
    message: string,
    context: {
      hasFilePath?: boolean;
      isModification?: boolean;
    }
  ): boolean;
}

class FeasibilityCheckTriggerImpl implements FeasibilityCheckTrigger {
  // 需要可行性分析的关键词
  private infrastructureKeywords = [
    '登录', '注册', '认证', '授权', '用户管理',
    '数据库', '表设计', 'ORM', '连接',
    '支付', '邮件', '短信', '存储',
    'API', '接口', '路由', '服务'
  ];
  
  // 不需要可行性分析的关键词
  private simpleOperationKeywords = [
    '删除', 'remove', 'delete',
    '重命名', 'rename', 'move',
    '添加函数', '修改变量', '修复bug',
    '生成文档', '添加注释'
  ];
  
  requiresFeasibilityAnalysis(
    intent: IntentType,
    message: string,
    context: {
      hasFilePath?: boolean;
      isModification?: boolean;
    }
  ): boolean {
    // 1. 简单文件操作不需要可行性分析
    if (this.isSimpleFileOperation(message)) {
      return false;
    }
    
    // 2. 简单代码修改不需要可行性分析
    if (this.isSimpleCodeModification(message, context)) {
      return false;
    }
    
    // 3. 查询类问题不需要可行性分析
    if (intent === IntentType.QUERY || intent === IntentType.ANALYZE) {
      return false;
    }
    
    // 4. 需要基础设施的功能需要可行性分析
    if (this.requiresInfrastructure(message)) {
      return true;
    }
    
    // 5. 从0到1创建新功能需要可行性分析
    if (intent === IntentType.GENERATE && !context.hasFilePath) {
      return true;
    }
    
    // 6. 默认：修改现有功能不需要可行性分析（假设基础设施已存在）
    return false;
  }
  
  private isSimpleFileOperation(message: string): boolean {
    const patterns = [
      /删除\s+[\w\s]+文件/,
      /remove\s+[\w\s]+file/i,
      /delete\s+[\w\s]+file/i,
      /重命名\s+[\w\s]+为/,
      /rename\s+[\w\s]+to/i,
      /移动\s+[\w\s]+到/,
      /move\s+[\w\s]+to/i
    ];
    return patterns.some(pattern => pattern.test(message));
  }
  
  private isSimpleCodeModification(
    message: string,
    context: { hasFilePath?: boolean; isModification?: boolean }
  ): boolean {
    if (!context.hasFilePath || !context.isModification) {
      return false;
    }
    
    const patterns = [
      /添加\s+函数/,
      /添加\s+方法/,
      /修改\s+变量/,
      /修复\s+bug/,
      /修复\s+错误/,
      /添加\s+注释/,
      /生成\s+文档/
    ];
    return patterns.some(pattern => pattern.test(message));
  }
  
  private requiresInfrastructure(message: string): boolean {
    return this.infrastructureKeywords.some(keyword => 
      message.includes(keyword)
    );
  }
}
```

### 方案2：基于任务复杂度的智能判断

```typescript
interface TaskComplexity {
  level: 'simple' | 'medium' | 'complex';
  requiresInfrastructure: boolean;
  requiresExternalServices: boolean;
  requiresArchitectureChange: boolean;
}

class ComplexityAnalyzer {
  analyze(message: string, intent: IntentType): TaskComplexity {
    // 分析任务复杂度
    const complexity = this.calculateComplexity(message, intent);
    
    return {
      level: complexity,
      requiresInfrastructure: this.checkInfrastructureRequirements(message),
      requiresExternalServices: this.checkExternalServices(message),
      requiresArchitectureChange: this.checkArchitectureChange(message)
    };
  }
  
  shouldPerformFeasibilityAnalysis(complexity: TaskComplexity): boolean {
    // 简单任务不需要可行性分析
    if (complexity.level === 'simple') {
      return false;
    }
    
    // 需要基础设施的任务需要可行性分析
    if (complexity.requiresInfrastructure) {
      return true;
    }
    
    // 需要外部服务的任务需要可行性分析
    if (complexity.requiresExternalServices) {
      return true;
    }
    
    // 需要架构变更的任务需要可行性分析
    if (complexity.requiresArchitectureChange) {
      return true;
    }
    
    return false;
  }
}
```

### 方案3：基于LLM的智能判断（推荐）

使用 LLM 来判断是否需要可行性分析：

```typescript
async function shouldPerformFeasibilityAnalysis(
  message: string,
  intent: IntentType,
  context: any
): Promise<boolean> {
  const prompt = `分析以下用户请求，判断是否需要可行性分析。

用户请求："${message}"
意图类型：${intent}

可行性分析包括：
- 检查数据库配置
- 检查外部服务配置
- 检查依赖是否安装
- 检查基础设施是否就绪

判断标准：
1. 简单操作（删除文件、重命名、添加函数等）→ 不需要
2. 需要基础设施的功能（登录、数据库、API等）→ 需要
3. 需要外部服务的功能（支付、邮件等）→ 需要
4. 需要架构变更的功能 → 需要
5. 查询类问题 → 不需要

只返回 JSON：
{
  "requiresFeasibilityAnalysis": true/false,
  "reason": "判断理由"
}`;

  const response = await llm.chat({ messages: [{ role: 'user', content: prompt }] });
  const result = JSON.parse(response.message);
  return result.requiresFeasibilityAnalysis;
}
```

## 通用性设计

### 原则：分层可行性分析

不是所有问题都需要完整的可行性分析，而是根据问题的复杂度进行**分层可行性分析**：

#### 第1层：简单操作（不需要可行性分析）
- 文件操作：删除、重命名、移动
- 简单代码修改：添加函数、修改变量
- 查询类问题：代码理解、功能查询

#### 第2层：中等复杂度（需要基础可行性分析）
- 修改现有功能：添加字段、修改逻辑
- 需要检查：相关文件是否存在、依赖是否安装

#### 第3层：高复杂度（需要完整可行性分析）
- 从0到1创建新功能：登录、订单管理等
- 需要检查：数据库配置、连接、框架、依赖等

### 通用可行性分析框架

设计一个通用的可行性分析框架，可以根据问题的类型动态调整检查项：

```typescript
interface FeasibilityCheckList {
  // 通用检查项
  fileExists?: string[];  // 需要检查的文件列表
  dependencies?: string[]; // 需要检查的依赖列表
  
  // 数据库相关检查项（如果功能需要数据库）
  databaseConfig?: {
    configFiles: string[];  // 配置文件路径
    connectionCheck: boolean; // 是否需要检查连接
    credentialsCheck: boolean; // 是否需要检查用户名密码
  };
  
  // 框架相关检查项（如果功能需要特定框架）
  frameworkCheck?: {
    framework: string;  // 框架名称
    configFiles: string[]; // 框架配置文件
  };
  
  // 外部服务检查项（如果功能需要外部服务）
  externalServices?: {
    service: string;  // 服务名称
    configKey: string; // 配置键名
  }[];
}

class FeasibilityAnalyzer {
  async analyze(
    message: string,
    intent: IntentType,
    checkList: FeasibilityCheckList
  ): Promise<FeasibilityResult> {
    const results: FeasibilityResult = {
      feasible: true,
      missingItems: [],
      warnings: []
    };
    
    // 根据检查清单动态执行检查
    if (checkList.fileExists) {
      // 检查文件是否存在
    }
    
    if (checkList.databaseConfig) {
      // 检查数据库配置
    }
    
    if (checkList.frameworkCheck) {
      // 检查框架配置
    }
    
    return results;
  }
}
```

## 具体实现建议

### 1. 在任务链构建中添加智能判断

```typescript
// 在 llmTaskChainBuilder.ts 中
private async buildTaskChain(...) {
  // 1. 判断是否需要可行性分析
  const requiresFeasibility = await this.shouldPerformFeasibilityAnalysis(
    context.message,
    intent,
    context
  );
  
  // 2. 如果需要，添加可行性检查任务
  if (requiresFeasibility) {
    nodes.push({
      tool: 'analyze_feasibility',
      params: {
        feature: context.message,
        requirements: this.extractRequirements(context.message)
      },
      reason: 'Plan: 可行性分析 - 检查必要的基础设施和配置',
      required: true
    });
  }
  
  // 3. 其他任务...
}
```

### 2. 在提示词中添加条件性可行性分析

```yaml
## CodeGen 规则
- 产出格式：只能用标准 Git diff
- 工具调用：生成 diff 后必须调用 apply_code_changes

### 可行性分析（根据问题复杂度决定是否需要）

**判断标准**：
- 简单操作（删除文件、重命名、添加函数等）→ **不需要**可行性分析，直接执行
- 需要基础设施的功能（登录、数据库、API等）→ **必须**进行可行性分析
- 需要外部服务的功能（支付、邮件等）→ **必须**进行可行性分析

**如果需要可行性分析**，在开始设计之前，**必须**检查：
1. 数据库配置（如果功能需要数据库）
2. 框架配置（如果功能需要特定框架）
3. 依赖安装（如果功能需要特定依赖）
4. 外部服务配置（如果功能需要外部服务）

**关键原则**：
- **简单操作**：直接执行，不需要可行性分析
- **复杂功能**：先进行可行性分析，再执行
- **如果缺少必要配置**：必须先创建配置，再生成功能代码
```

## 总结

### 核心设计原则

1. **智能触发**：根据问题的复杂度和依赖关系，智能决定是否需要可行性分析
2. **分层分析**：不是所有问题都需要完整的可行性分析，而是分层进行
3. **通用框架**：设计通用的可行性分析框架，可以根据问题类型动态调整检查项

### 判断标准

**不需要可行性分析**：
- 简单文件操作（删除、重命名、移动）
- 简单代码修改（添加函数、修改变量）
- 查询类问题（代码理解、功能查询）

**需要可行性分析**：
- 需要基础设施的功能（登录、数据库、API等）
- 需要外部服务的功能（支付、邮件等）
- 需要架构变更的功能

### 实现方式

1. **基于关键词和意图的规则判断**（快速、准确）
2. **基于LLM的智能判断**（灵活、适应性强）
3. **混合方式**：规则判断 + LLM 确认（推荐）

这样既保证了通用性，又避免了过度分析，确保系统能够智能地处理各种类型的问题。

