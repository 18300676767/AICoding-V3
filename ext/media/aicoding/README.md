# AI Coding 前端架构说明

## 📁 目录结构

```
aicoding/
├── app.js                    # 应用主入口
├── index.html               # HTML模板
├── main.js                  # 旧版入口（保留兼容）
├── style.css                # 基础样式
├── styles.css               # 扩展样式
│
├── utils/                   # 工具模块
│   ├── types.js            # 类型定义和常量
│   ├── helpers.js          # 通用工具函数
│   └── diff-utils.js       # Diff相关工具
│
├── services/                # 服务层
│   └── message-service.js  # 消息通信服务
│
└── view/                   # 视图组件
    ├── chat-ui.js          # 聊天界面主组件
    ├── chat-input.js       # 聊天输入组件
    ├── chat-history.js     # 聊天历史组件
    ├── chat-message.js     # 聊天消息组件
    ├── markdown-renderer.js # Markdown渲染器
    ├── code-block.js       # 代码块组件
    └── workspace-change-file.js # 工作区变更文件组件
```

## 🏗️ 架构设计原则

### 1. 模块化设计
- **低耦合**：每个模块职责单一，通过接口通信
- **高内聚**：相关功能集中在同一模块
- **可复用**：组件可在不同场景复用

### 2. 文件组织
- **utils/**：纯函数工具，无副作用
- **services/**：业务逻辑和外部通信
- **view/**：UI组件，负责渲染和交互

### 3. 代码规范
- 单文件不超过300行
- 使用ES6模块化
- 函数式编程优先
- 清晰的命名和注释

## 🔧 核心组件说明

### ChatUI (chat-ui.js)
主聊天界面组件，整合所有子组件：
- 管理聊天历史和输入
- 处理消息路由
- 协调组件间通信

### ChatHistory (chat-history.js)
聊天历史管理器：
- 增量更新消息列表
- 防抖优化性能
- 智能复用DOM元素

### ChatInput (chat-input.js)
聊天输入组件：
- 处理用户输入
- 自动调整高度
- 发送消息到扩展

### ChatMessage (chat-message.js)
消息气泡组件：
- 渲染用户和AI消息
- 支持Markdown和代码块
- 处理工作区变更卡片

### MarkdownRenderer (markdown-renderer.js)
Markdown渲染器：
- 解析Markdown语法
- 处理代码块
- 支持Diff格式

### CodeBlock (code-block.js)
代码块组件：
- 语法高亮显示
- 折叠/展开功能
- Diff行号显示

### WorkspaceChangeFile (workspace-change-file.js)
文件变更卡片：
- 显示文件Diff
- 接受/拒绝操作
- 状态管理

## 🚀 使用方式

### 新架构（推荐）
```html
<script type="module" src="app.js"></script>
```

### 旧架构（兼容）
```html
<script src="main.js"></script>
```

## 📝 开发指南

### 添加新组件
1. 在 `view/` 目录创建组件文件
2. 导出组件类或函数
3. 在 `chat-ui.js` 中集成

### 添加新工具函数
1. 在 `utils/` 目录创建工具文件
2. 导出纯函数
3. 在组件中导入使用

### 样式规范
- 使用CSS变量适配VS Code主题
- 遵循BEM命名规范
- 保持响应式设计

## 🔄 迁移计划

当前状态：
- ✅ 新架构核心组件已完成
- ⏳ 逐步迁移旧代码到新架构
- ⏳ 添加File UI和Todo UI组件
- ⏳ 优化样式和交互

## 📚 相关文档

- [模块结构说明](../../../docs/development/模块结构说明.md)
- [开发路线图](../../../docs/DEVELOPMENT_ROADMAP.md)

