# AI Coding Extension (重构版)

## 📋 项目概述

这是 AI Coding VS Code 插件的重构版本，采用全新的模块化架构设计，实现了细粒度的功能拆分和高度可扩展的架构。

## 🏗️ 目录结构

```
ext/
├── src/                          # 源代码目录
│   ├── core/                     # 核心框架
│   │   ├── integration-manager.ts    # 集成管理器
│   │   ├── module-registry.ts        # 模块注册表
│   │   ├── event-bus.ts              # 事件总线
│   │   ├── dependency-injector.ts    # 依赖注入容器
│   │   └── types.ts                  # 核心类型定义
│   │
│   ├── features/                 # 功能模块
│   │   ├── chat/                 # 聊天功能模块
│   │   │   ├── handlers/         # 消息处理器
│   │   │   ├── actions/          # 动作处理器
│   │   │   ├── services/          # 业务服务
│   │   │   └── utils/            # 工具函数
│   │   ├── file/                 # 文件功能模块
│   │   ├── diff/                 # Diff 功能模块
│   │   ├── todo/                 # Todo 功能模块
│   │   ├── workspace/            # 工作区功能模块
│   │   ├── session/              # 会话功能模块
│   │   ├── command/              # 命令功能模块
│   │   ├── config/               # 配置功能模块
│   │   ├── user/                 # 用户功能模块
│   │   ├── tool/                 # 工具调用功能模块
│   │   ├── editor/               # 编辑器交互功能模块
│   │   └── suggestion/           # 代码提示功能模块
│   │
│   ├── communication/            # 通信层
│   │   ├── local-service/        # Local Service 客户端
│   │   ├── remote-service/       # Remote Service 客户端
│   │   └── message/              # 消息协议
│   │
│   ├── ui/                       # UI 层
│   │   ├── managers/             # UI 管理器
│   │   ├── treeviews/            # TreeView
│   │   ├── webview/              # Webview 相关
│   │   ├── handlers/             # UI 处理器
│   │   └── actions/               # UI 动作处理器
│   │
│   ├── keyboard/                 # 快捷键管理
│   ├── context-menu/             # 上下文菜单
│   └── utils/                    # 通用工具函数
│
├── media/                        # 前端资源
│   └── aicoding/                 # AI Coding 前端（原 gemini）
│       ├── controllers/          # 控制器
│       ├── services/              # 服务
│       ├── utils/                 # 工具函数
│       ├── view/                  # 视图组件
│       ├── index.html             # 主页面
│       ├── main.js                # 主入口
│       ├── style.css              # 样式文件
│       └── styles.css             # 样式文件
│
├── docs/                         # 文档目录
├── out/                          # 编译输出目录
├── package.json                  # 项目配置
├── tsconfig.json                 # TypeScript 配置
└── README.md                     # 本文件
```

## 🎯 架构特点

### 1. 三层架构（Manager → Handler → Action）
- **Manager**：协调模块内流程（< 200 行）
- **Handler**：处理消息和事件（< 150 行）
- **Action**：处理具体动作（< 100 行）

### 2. 细粒度模块拆分
- 每个功能模块独立目录
- 每个模块包含 handlers/、actions/、services/、utils/ 子目录
- 文件大小严格限制：微模块 < 100 行，小模块 100-150 行，中模块 150-200 行

### 3. 事件驱动架构
- 使用事件总线进行模块间通信
- 低耦合，高内聚
- 易于扩展和维护

### 4. 依赖注入
- 通过依赖注入容器管理模块依赖
- 支持接口抽象和实现分离

## 🚀 快速开始

### 安装依赖
```bash
npm install
```

### 编译
```bash
npm run compile
```

### 开发模式（监听文件变化）
```bash
npm run watch
```

### 打包插件
```bash
npm run package
```

## 📝 开发规范

### 文件大小限制
- **微模块**：< 100 行（动作处理器、工具函数）
- **小模块**：100-150 行（处理器、服务）
- **中模块**：150-200 行（管理器、控制器）
- **大模块**：> 200 行（需要拆分）

### 命名规范
- **管理器**：`*-manager.ts`
- **处理器**：`*-handler.ts`（处理消息、事件）
- **动作处理器**：`*-action-handler.ts`（处理具体动作）
- **服务**：`*-service.ts`
- **工具**：`*-utils.ts` 或 `*-helper.ts`

### 模块职责
- **单一职责**：每个模块只做一件事
- **高内聚**：相关功能放在同一模块
- **低耦合**：通过事件总线通信，避免直接依赖

## 🔧 功能模块

### 编辑器交互
- **快速问答**（Ctrl+Shift+K）：在编辑器中快速提问
- **代码提示**（Tab 键）：聚焦 3 秒后按 Tab 键触发代码联想
- **上下文菜单**：右击菜单快速操作

### 聊天功能
- 流式响应处理
- 历史记录管理
- 状态管理

### 文件操作
- 文件打开、保存、读取
- 文件搜索、创建、删除
- 文件移动、重命名、复制

### Diff 功能
- Diff 预览、应用、拒绝
- 多种动作支持（save、cancel、plus、minus、keep 等）

### Todo 功能
- Todo 列表管理
- 执行、取消、重试
- 状态更新和依赖管理

## 📚 相关文档

- [架构设计文档](./docs/PLUGIN_ARCHITECTURE_DESIGN_V2.md)
- [重构计划](./docs/PLUGIN_REFACTORING_PLAN.md)
- [集成管理器示例](./docs/INTEGRATION_MANAGER_EXAMPLE.md)

## 🔄 与旧版本的区别

1. **目录结构**：全新的模块化目录结构，与 `extension/` 目录并行
2. **命名规范**：所有 `gemini` 相关命名已替换为 `aicoding`
3. **架构设计**：采用细粒度拆分，每个模块职责单一
4. **扩展性**：新增功能只需添加新模块，无需修改现有代码

## 📄 许可证

[待补充]

