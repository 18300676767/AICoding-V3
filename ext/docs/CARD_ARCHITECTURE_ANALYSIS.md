# 卡片架构分析与统一设计方案

## 当前实现分析

### 现有卡片类型

1. **Markdown 卡片** (`markdown-card`)
   - 功能：容器，可包含标题、段落、列表、代码块等
   - 操作：无（纯展示）
   - 实现：`createMarkdownCard()` 创建简单容器

2. **Diff 卡片** (`workspace-change-card`)
   - 功能：展示 diff 代码块
   - 操作：accept、reject、copy
   - 实现：`createDiffCardFromCodeBlock()` 创建带操作按钮的卡片

3. **代码块** (`code-block`)
   - 功能：展示代码（支持语法高亮）
   - 操作：copy、展开/折叠
   - 实现：`createCodeBlock()` 创建代码块组件

### 问题分析

1. **架构不统一**：每种卡片类型都有独立的实现，缺乏统一的基础架构
2. **功能重复**：copy 按钮在多个地方重复实现
3. **扩展性差**：添加新卡片类型需要重新设计，无法复用
4. **逻辑混乱**：markdown 卡片可以包含代码，但代码卡片不能包含 markdown

## 统一架构设计方案

### 核心思想

**所有卡片类型都基于同一个基础架构，通过配置区分类型和操作按钮**

### 架构设计

```
基础卡片容器 (BaseCard)
├── 卡片类型配置 (CardType)
│   ├── markdown: 支持嵌套所有内容类型
│   ├── code: 支持嵌套 markdown、其他代码
│   ├── command: 支持嵌套 markdown、代码
│   └── diff: 特殊类型，支持嵌套代码
│
├── 操作按钮配置 (ActionButtons)
│   ├── code/markdown: [accept, reject, copy]
│   ├── command: [run, copy]
│   └── diff: [accept, reject, copy]
│
└── 内容渲染器 (ContentRenderer)
    ├── 支持递归渲染
    ├── 支持嵌套不同类型内容
    └── 根据上下文自动选择渲染器
```

### 实现方案

#### 1. 卡片类型定义

```javascript
// card-types.js
export const CardType = {
  MARKDOWN: 'markdown',
  CODE: 'code',
  COMMAND: 'command',
  DIFF: 'diff'
};

export const ActionType = {
  ACCEPT: 'accept',
  REJECT: 'reject',
  COPY: 'copy',
  RUN: 'run'
};

// 卡片配置
export const CardConfig = {
  [CardType.MARKDOWN]: {
    className: 'markdown-card',
    actions: [], // 纯展示
    supportsNested: [CardType.CODE, CardType.COMMAND, CardType.MARKDOWN]
  },
  [CardType.CODE]: {
    className: 'code-card',
    actions: [ActionType.ACCEPT, ActionType.REJECT, ActionType.COPY],
    supportsNested: [CardType.MARKDOWN, CardType.CODE]
  },
  [CardType.COMMAND]: {
    className: 'command-card',
    actions: [ActionType.RUN, ActionType.COPY],
    supportsNested: [CardType.MARKDOWN, CardType.CODE]
  },
  [CardType.DIFF]: {
    className: 'workspace-change-card',
    actions: [ActionType.ACCEPT, ActionType.REJECT, ActionType.COPY],
    supportsNested: [CardType.CODE]
  }
};
```

#### 2. 统一卡片创建函数

```javascript
// card-factory.js
export function createCard(type, content, options = {}) {
  const config = CardConfig[type];
  if (!config) {
    throw new Error(`Unknown card type: ${type}`);
  }

  const card = document.createElement('div');
  card.className = config.className;
  card.setAttribute('data-card-type', type);

  // 创建操作按钮（如果有）
  if (config.actions.length > 0) {
    const actionsBar = createActionBar(config.actions, type, content, options);
    card.append(actionsBar);
  }

  // 创建内容区域
  const contentArea = document.createElement('div');
  contentArea.className = `${config.className}__content`;
  
  // 根据内容类型递归渲染
  const contentFragment = renderCardContent(content, type, options);
  contentArea.append(contentFragment);
  
  card.append(contentArea);
  
  return card;
}
```

#### 3. 内容渲染器

```javascript
// card-content-renderer.js
export function renderCardContent(content, parentCardType, options = {}) {
  const fragment = document.createDocumentFragment();
  
  // 检测内容类型
  const contentType = detectContentType(content);
  
  // 根据内容类型选择渲染器
  switch (contentType) {
    case 'markdown':
      return renderMarkdownContent(content, parentCardType, options);
    case 'code':
      return renderCodeContent(content, parentCardType, options);
    case 'command':
      return renderCommandContent(content, parentCardType, options);
    default:
      return renderPlainText(content);
  }
}

function detectContentType(content) {
  // 检测逻辑：
  // 1. 如果有 ##startMarkdown## 标记 -> markdown
  // 2. 如果有 ```code``` 标记 -> code
  // 3. 如果有 ```command``` 或 ```bash``` 标记 -> command
  // 4. 否则 -> plain text
}
```

#### 4. 操作按钮工厂

```javascript
// action-button-factory.js
export function createActionBar(actions, cardType, content, options) {
  const actionsBar = document.createElement('div');
  actionsBar.className = `${CardConfig[cardType].className}__actions`;

  actions.forEach(actionType => {
    const button = createActionButton(actionType, cardType, content, options);
    actionsBar.append(button);
  });

  return actionsBar;
}

function createActionButton(actionType, cardType, content, options) {
  const button = document.createElement('button');
  button.className = `card-action card-action--${actionType}`;
  button.setAttribute('data-action', actionType);
  
  // 根据操作类型设置图标和文本
  const actionConfig = ActionButtonConfig[actionType];
  button.innerHTML = actionConfig.icon;
  button.title = actionConfig.tooltip;
  
  // 绑定事件处理器
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    handleAction(actionType, cardType, content, options);
  });
  
  return button;
}
```

### 优势

1. **统一架构**：所有卡片类型基于同一套基础架构
2. **配置驱动**：通过配置定义卡片类型和操作，易于扩展
3. **支持嵌套**：任何卡片类型都可以包含其他类型的内容
4. **代码复用**：操作按钮、内容渲染器等可以复用
5. **易于维护**：修改基础架构即可影响所有卡片类型

### 迁移方案

1. **阶段一**：创建统一卡片架构，保持向后兼容
2. **阶段二**：逐步迁移现有卡片类型到新架构
3. **阶段三**：移除旧实现，统一使用新架构

### 示例：使用新架构

```javascript
// 创建 markdown 卡片（可以包含代码）
const markdownCard = createCard(CardType.MARKDOWN, markdownContent);

// 创建代码卡片（可以包含 markdown 说明）
const codeCard = createCard(CardType.CODE, codeContent, {
  nestedContent: markdownExplanation
});

// 创建命令卡片（可以包含 markdown 说明和代码示例）
const commandCard = createCard(CardType.COMMAND, commandContent, {
  nestedContent: {
    before: markdownExplanation,
    after: codeExample
  }
});
```

## 总结

用户的分析非常正确：
1. ✅ Markdown 卡片可以包含代码，那么代码卡片也应该可以包含 markdown
2. ✅ 只需要在 markdown 卡片的基础上增加类型配置即可
3. ✅ 操作按钮根据卡片类型配置：code/markdown 有 accept/reject/copy，command 有 run/copy

这个统一架构设计可以：
- 减少代码重复
- 提高可维护性
- 增强扩展性
- 支持更灵活的内容嵌套

