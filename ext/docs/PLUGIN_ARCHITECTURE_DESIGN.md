# 插件功能组织架构设计

## 📋 设计依据

本文档基于以下系统文档重新梳理插件功能组织架构：

- **Local Service API**：本地服务接口定义
- **Remote Service API**：远程服务接口定义
- **WebSocket 协议**：实时通信协议
- **工具架构**：三层工具分类体系
- **时序图描述**：系统交互流程
- **提示词规划**：LLM 交互规范

## 🎯 插件核心职责

### 1. 用户界面层（UI Layer）
- **Webview 管理**：侧边栏视图、面板视图
- **TreeView 管理**：任务树、配置树、用户树
- **消息展示**：聊天消息、代码块、Diff 预览
- **用户交互**：输入处理、按钮操作、文件选择

### 2. 通信协调层（Communication Layer）
- **Local Service 通信**：WebSocket 连接、HTTP 请求
- **Remote Service 通信**：通过 Local Service 或直接连接
- **消息路由**：消息分发、协议转换
- **连接管理**：连接建立、重连、心跳

### 3. 状态管理层（State Layer）
- **会话状态**：当前会话、历史记录
- **Todos 状态**：任务列表、任务状态
- **工作区状态**：打开文件、选中文本
- **UI 状态**：面板状态、视图状态

### 4. 业务逻辑层（Business Layer）
- **聊天处理**：消息发送、流式接收、历史管理
- **文件操作**：文件保存、Diff 应用、预览
- **工具调用**：工具执行、结果处理
- **任务管理**：任务创建、状态更新、取消

## 🏗️ 架构设计

### 整体架构图

```
┌─────────────────────────────────────────────────────────────┐
│                    Extension Host (TypeScript)              │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         Integration Manager (集成管理器)              │  │
│  │  - 模块注册与发现                                      │  │
│  │  - 生命周期管理                                        │  │
│  │  - 事件总线                                            │  │
│  │  - 依赖注入                                            │  │
│  └──────────────────────────────────────────────────────┘  │
│                          ↓                                   │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              Feature Modules (功能模块)             │  │
│  │  - Chat Module (聊天模块)                            │  │
│  │  - File Module (文件模块)                           │  │
│  │  - Diff Module (Diff 模块)                           │  │
│  │  - Todo Module (任务模块)                            │  │
│  │  - Workspace Module (工作区模块)                      │  │
│  └──────────────────────────────────────────────────────┘  │
│                          ↓                                   │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              Core Services (核心服务)                 │  │
│  │  - Local Service Client                               │  │
│  │  - Remote Service Client                              │  │
│  │  - State Manager                                      │  │
│  │  - Event Bus                                          │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│                    Webview (HTML/CSS/JS)                    │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         Frontend Integration Manager                  │  │
│  │  - 前端模块注册                                        │  │
│  │  - 前端事件总线                                        │  │
│  └──────────────────────────────────────────────────────┘  │
│                          ↓                                   │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              Frontend Modules                         │  │
│  │  - Chat Controller/View                              │  │
│  │  - Diff Renderer                                     │  │
│  │  - Code Block View                                   │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## 📁 目录结构设计

### Extension Host (TypeScript)

```
extension/src/
├── core/                              # 核心框架（< 200 行/文件）
│   ├── integration-manager.ts         # 集成管理器
│   ├── module-registry.ts              # 模块注册表
│   ├── event-bus.ts                    # 事件总线
│   ├── dependency-injector.ts          # 依赖注入容器
│   └── types.ts                        # 核心类型定义
│
├── ui/                                 # UI 层
│   ├── managers/                      # UI 管理器（< 200 行/文件）
│   │   ├── sidebar-manager.ts         # 侧边栏管理器
│   │   ├── panel-manager.ts            # 面板管理器
│   │   └── webview-base.ts             # Webview 基类
│   │
│   ├── treeviews/                      # TreeView（< 200 行/文件）
│   │   ├── task-treeview.ts            # 任务树视图
│   │   ├── config-treeview.ts          # 配置树视图
│   │   └── user-treeview.ts            # 用户树视图
│   │
│   └── webview/                        # Webview 相关（< 200 行/文件）
│       ├── webview-provider.ts         # Webview 提供者基类
│       ├── html-generator.ts           # HTML 生成器
│       └── resource-manager.ts         # 资源管理器
│
├── features/                           # 功能模块（每个 < 300 行）
│   ├── chat/                          # 聊天功能模块
│   │   ├── chat-manager.ts            # 聊天管理器（协调）
│   │   ├── chat-handler.ts            # 聊天消息处理器
│   │   ├── chat-state.ts              # 聊天状态管理
│   │   └── chat-service.ts            # 聊天业务服务
│   │
│   ├── file/                          # 文件功能模块
│   │   ├── file-manager.ts            # 文件管理器
│   │   ├── file-handler.ts            # 文件操作处理器
│   │   ├── file-save-handler.ts       # 文件保存处理器
│   │   └── file-service.ts            # 文件业务服务
│   │
│   ├── diff/                          # Diff 功能模块
│   │   ├── diff-manager.ts            # Diff 管理器
│   │   ├── diff-handler.ts            # Diff 处理
│   │   ├── diff-applier.ts            # Diff 应用器
│   │   ├── diff-validator.ts          # Diff 验证器
│   │   └── diff-preview-handler.ts    # Diff 预览处理器
│   │
│   ├── todo/                          # Todo 功能模块
│   │   ├── todo-manager.ts            # Todo 管理器
│   │   ├── todo-handler.ts            # Todo 消息处理器
│   │   ├── todo-state.ts              # Todo 状态管理
│   │   └── todo-service.ts            # Todo 业务服务
│   │
│   ├── workspace/                     # 工作区功能模块
│   │   ├── workspace-manager.ts       # 工作区管理器
│   │   ├── workspace-context.ts        # 工作区上下文
│   │   ├── snapshot-handler.ts        # 快照处理器
│   │   └── workspace-service.ts       # 工作区业务服务
│   │
│   └── session/                       # 会话功能模块
│       ├── session-manager.ts         # 会话管理器
│       ├── session-handler.ts         # 会话消息处理器
│       ├── session-state.ts           # 会话状态管理
│       └── session-service.ts         # 会话业务服务
│
├── communication/                      # 通信层（< 300 行/文件）
│   ├── local-service/                 # Local Service 通信
│   │   ├── local-service-client.ts    # Local Service 客户端
│   │   ├── websocket-client.ts        # WebSocket 客户端
│   │   ├── http-client.ts             # HTTP 客户端
│   │   └── message-serializer.ts      # 消息序列化
│   │
│   ├── remote-service/                # Remote Service 通信
│   │   ├── remote-service-client.ts   # Remote Service 客户端
│   │   ├── websocket-client.ts        # WebSocket 客户端
│   │   ├── http-client.ts             # HTTP 客户端
│   │   └── sse-client.ts              # SSE 客户端（流式响应）
│   │
│   └── protocol/                      # 协议定义（< 200 行/文件）
│       ├── local-protocol.ts          # Local Service 协议
│       ├── remote-protocol.ts         # Remote Service 协议
│       └── message-types.ts           # 消息类型定义
│
├── services/                           # 核心服务（< 200 行/文件）
│   ├── state/                          # 状态管理服务
│   │   ├── state-manager.ts           # 状态管理器
│   │   ├── session-state.ts           # 会话状态
│   │   ├── todo-state.ts              # Todo 状态
│   │   └── workspace-state.ts         # 工作区状态
│   │
│   ├── history/                       # 历史记录服务
│   │   ├── history-manager.ts         # 历史管理器
│   │   ├── history-storage.ts         # 历史存储
│   │   └── history-builder.ts         # 历史构建器
│   │
│   └── workspace/                     # 工作区服务
│       ├── workspace-context.ts       # 工作区上下文
│       ├── file-watcher.ts            # 文件监听器
│       └── env-snapshot.ts            # 环境快照
│
├── utils/                              # 工具函数（< 150 行/文件）
│   ├── diff-utils.ts                  # Diff 工具
│   ├── path-utils.ts                  # 路径工具
│   ├── message-formatter.ts           # 消息格式化
│   ├── file-diagnostics.ts           # 文件诊断
│   └── pre-save-validator.ts          # 保存前验证
│
└── extension.ts                        # 插件入口（< 200 行）
```

### Webview Frontend (HTML/CSS/JavaScript)

```
extension/media/
├── core/                              # 前端核心框架
│   ├── integration-manager.js        # 前端集成管理器（< 200 行）
│   ├── module-loader.js              # 模块加载器（< 150 行）
│   ├── event-bus.js                  # 前端事件总线（< 150 行）
│   └── vscode-api.js                 # VS Code API 封装（< 200 行）
│
├── modules/                           # 前端功能模块
│   ├── chat/                         # 聊天模块
│   │   ├── chat-controller.js        # 聊天控制器（< 200 行）
│   │   ├── chat-view.js              # 聊天视图（< 200 行）
│   │   ├── chat-state.js             # 聊天状态（< 150 行）
│   │   └── message-renderer.js       # 消息渲染器（< 200 行）
│   │
│   ├── diff/                         # Diff 模块
│   │   ├── diff-controller.js       # Diff 控制器（< 200 行）
│   │   ├── diff-renderer.js         # Diff 渲染器（< 200 行）
│   │   ├── diff-actions.js          # Diff 操作（< 150 行）
│   │   └── diff-validator.js        # Diff 验证器（< 150 行）
│   │
│   ├── code-block/                   # 代码块模块
│   │   ├── code-block-controller.js  # 代码块控制器（< 200 行）
│   │   ├── code-block-view.js        # 代码块视图（< 150 行）
│   │   └── code-block-actions.js     # 代码块操作（< 150 行）
│   │
│   └── todo/                         # Todo 模块
│       ├── todo-controller.js        # Todo 控制器（< 200 行）
│       ├── todo-view.js              # Todo 视图（< 200 行）
│       └── todo-state.js            # Todo 状态（< 150 行）
│
├── services/                          # 前端服务
│   ├── vscode-service.js            # VS Code API 服务（< 200 行）
│   ├── message-service.js            # 消息服务（< 150 行）
│   └── storage-service.js            # 存储服务（< 150 行）
│
├── utils/                             # 工具函数
│   ├── format-utils.js               # 格式化工具（< 150 行）
│   ├── dom-utils.js                  # DOM 工具（< 150 行）
│   └── validation-utils.js           # 验证工具（< 100 行）
│
└── styles/                            # 样式文件
    ├── base.css                      # 基础样式
    ├── chat.css                      # 聊天样式
    ├── diff.css                      # Diff 样式
    ├── code-block.css                # 代码块样式
    └── todo.css                      # Todo 样式
```

## 🔧 功能模块设计

### 1. Chat Module (聊天模块)

**职责**：
- 处理用户输入
- 发送聊天请求到 Remote Service
- 接收流式响应
- 管理聊天历史
- 更新 UI

**模块组成**：
- `chat-manager.ts`：协调聊天流程
- `chat-handler.ts`：处理聊天消息
- `chat-state.ts`：管理聊天状态
- `chat-service.ts`：调用 Remote Service

**交互流程**：
```
用户输入 → Chat Handler → Chat Service → Remote Service
                ↓
         Chat State (更新历史)
                ↓
         UI 更新 (流式显示)
```

### 2. File Module (文件模块)

**职责**：
- 处理文件保存请求
- 应用代码变更
- 文件操作验证
- 文件状态管理

**模块组成**：
- `file-manager.ts`：协调文件操作
- `file-handler.ts`：处理文件消息
- `file-save-handler.ts`：处理保存请求
- `file-service.ts`：调用 Local Service

**交互流程**：
```
Remote Service → File Handler → File Service → Local Service
                                    ↓
                            VS Code API (保存文件)
```

### 3. Diff Module (Diff 模块)

**职责**：
- 解析 Diff 格式
- 预览 Diff 变更
- 应用 Diff 变更
- 验证 Diff 有效性

**模块组成**：
- `diff-manager.ts`：协调 Diff 流程
- `diff-handler.ts`：处理 Diff 消息
- `diff-applier.ts`：应用 Diff
- `diff-validator.ts`：验证 Diff
- `diff-preview-handler.ts`：预览 Diff

**交互流程**：
```
Remote Service → Diff Handler → Diff Validator
                                    ↓
                            Diff Preview (UI)
                                    ↓
                            用户确认 → Diff Applier
```

### 4. Todo Module (Todo 模块)

**职责**：
- 接收 Todo 列表
- 更新 Todo 状态
- 执行 Todo 任务
- 取消 Todo 任务
- 管理 Todo 状态

**模块组成**：
- `todo-manager.ts`：协调 Todo 流程
- `todo-handler.ts`：处理 Todo 消息
- `todo-state.ts`：管理 Todo 状态
- `todo-service.ts`：与 Remote Service 通信

**交互流程**：
```
Remote Service → Todo Handler → Todo State (更新)
                                    ↓
                            用户操作 → Todo Service → Remote Service
```

### 5. Workspace Module (工作区模块)

**职责**：
- 收集工作区上下文
- 生成项目快照
- 管理环境快照
- 监听文件变化

**模块组成**：
- `workspace-manager.ts`：协调工作区操作
- `workspace-context.ts`：收集上下文
- `snapshot-handler.ts`：处理快照请求
- `workspace-service.ts`：调用 Local Service

**交互流程**：
```
用户请求 → Workspace Manager → Workspace Context
                                    ↓
                            Local Service (生成快照)
```

### 6. Session Module (会话模块)

**职责**：
- 管理会话生命周期
- 处理会话取消
- 管理会话状态
- 清理会话资源

**模块组成**：
- `session-manager.ts`：协调会话流程
- `session-handler.ts`：处理会话消息
- `session-state.ts`：管理会话状态
- `session-service.ts`：与 Remote Service 通信

**交互流程**：
```
用户操作 → Session Handler → Session Service → Remote Service
                                    ↓
                            Session State (更新)
```

## 🔄 通信流程设计

### 1. 聊天流程

```
用户输入
    ↓
Chat Handler (Extension Host)
    ↓
Chat Service → Remote Service (HTTP/WebSocket)
    ↓
SSE 流式响应
    ↓
Chat Handler (接收流式数据)
    ↓
Event Bus → Chat View (Webview)
    ↓
UI 更新
```

### 2. 文件保存流程

```
Remote Service (工具调用)
    ↓
Local Service (WebSocket)
    ↓
File Handler (Extension Host)
    ↓
File Save Handler → VS Code API
    ↓
文件保存成功
    ↓
File Handler → Local Service (确认)
    ↓
Local Service → Remote Service (确认)
```

### 3. Diff 应用流程

```
Remote Service (生成 Diff)
    ↓
Local Service (WebSocket)
    ↓
Diff Handler (Extension Host)
    ↓
Diff Validator (验证)
    ↓
Diff Preview (Webview UI)
    ↓
用户确认
    ↓
Diff Applier → VS Code API
    ↓
Diff Handler → Local Service (确认)
```

### 4. Todo 管理流程

```
Remote Service (生成 Todo 列表)
    ↓
WebSocket (todo-list 消息)
    ↓
Todo Handler (Extension Host)
    ↓
Todo State (存储)
    ↓
Todo View (Webview UI)
    ↓
用户操作 (执行/取消)
    ↓
Todo Service → Remote Service (WebSocket)
    ↓
Remote Service (状态更新)
    ↓
Todo Handler (更新状态)
    ↓
Todo View (更新 UI)
```

## 📊 状态管理设计

### 状态层次

```
Global State (全局状态)
    ├── Session State (会话状态)
    │   ├── currentSessionId
    │   ├── sessionHistory
    │   └── sessionStatus
    │
    ├── Chat State (聊天状态)
    │   ├── chatHistory
    │   ├── currentChatSectionId
    │   └── chatStatus
    │
    ├── Todo State (Todo 状态)
    │   ├── todoList (Map<sessionId, Todo[]>)
    │   └── todoStatus
    │
    └── Workspace State (工作区状态)
        ├── workspaceRoot
        ├── openFiles
        └── selectedText
```

### 状态更新流程

```
事件触发
    ↓
Event Bus
    ↓
State Manager (更新状态)
    ↓
Event Bus (状态变更事件)
    ↓
UI 模块 (订阅状态变更)
    ↓
UI 更新
```

## 🎨 UI 组件设计

### 1. Sidebar View (侧边栏视图)

**组件**：
- Chat Input (输入框)
- Chat History (历史记录)
- Code Blocks (代码块)
- Diff Preview (Diff 预览)
- Todo List (任务列表)

**模块**：
- `sidebar-manager.ts`：管理侧边栏
- `chat-handler.ts`：处理聊天
- `diff-handler.ts`：处理 Diff
- `todo-handler.ts`：处理 Todo

### 2. Panel View (面板视图)

**组件**：
- Chat Interface (聊天界面)
- Code Editor (代码编辑器)
- Diff Viewer (Diff 查看器)
- Todo Manager (任务管理器)

**模块**：
- `panel-manager.ts`：管理面板
- `chat-handler.ts`：处理聊天
- `diff-handler.ts`：处理 Diff
- `todo-handler.ts`：处理 Todo

### 3. TreeView (树视图)

**组件**：
- Task TreeView (任务树)
- Config TreeView (配置树)
- User TreeView (用户树)

**模块**：
- `task-treeview.ts`：任务树
- `config-treeview.ts`：配置树
- `user-treeview.ts`：用户树

## 🔌 集成管理器设计

### 模块注册

```typescript
// 注册所有功能模块
integrationManager.registerAll([
  // 核心服务
  new StateManager(),
  new HistoryManager(),
  new WorkspaceService(),
  
  // 通信服务
  new LocalServiceClient(),
  new RemoteServiceClient(),
  
  // 功能模块
  new ChatManager(),
  new FileManager(),
  new DiffManager(),
  new TodoManager(),
  new WorkspaceManager(),
  new SessionManager(),
  
  // UI 管理器
  new SidebarManager(),
  new PanelManager(),
]);
```

### 模块初始化顺序

1. **核心服务**：State Manager, Event Bus
2. **通信服务**：Local Service Client, Remote Service Client
3. **业务服务**：History Manager, Workspace Service
4. **功能模块**：Chat, File, Diff, Todo, Workspace, Session
5. **UI 管理器**：Sidebar Manager, Panel Manager

### 事件总线设计

**事件命名规范**：
- `chat:input` - 聊天输入
- `chat:response` - 聊天响应
- `file:save` - 文件保存
- `diff:preview` - Diff 预览
- `diff:apply` - Diff 应用
- `todo:list` - Todo 列表
- `todo:update` - Todo 更新
- `session:create` - 会话创建
- `session:cancel` - 会话取消

## 📝 开发规范

### 文件大小限制
- **小模块**：< 150 行（工具函数、简单服务）
- **中模块**：150-300 行（功能模块、处理器）
- **大模块**：> 300 行（需要拆分）

### 模块职责
- **单一职责**：每个模块只做一件事
- **高内聚**：相关功能放在同一模块
- **低耦合**：通过事件总线通信，避免直接依赖

### 命名规范
- **管理器**：`*-manager.ts`
- **处理器**：`*-handler.ts`
- **服务**：`*-service.ts`
- **状态**：`*-state.ts`
- **工具**：`*-utils.ts` 或 `*-helper.ts`

## 🚀 实施计划

### 阶段 1：核心框架（1-2 周）
1. 实现集成管理器
2. 实现模块注册表
3. 实现事件总线
4. 实现依赖注入

### 阶段 2：通信层（1-2 周）
1. 实现 Local Service 客户端
2. 实现 Remote Service 客户端
3. 实现消息协议
4. 实现连接管理

### 阶段 3：功能模块（3-4 周）
1. 实现 Chat 模块
2. 实现 File 模块
3. 实现 Diff 模块
4. 实现 Todo 模块
5. 实现 Workspace 模块
6. 实现 Session 模块

### 阶段 4：UI 层（2-3 周）
1. 重构 Sidebar Manager
2. 重构 Panel Manager
3. 实现前端集成管理器
4. 重构前端模块

### 阶段 5：测试和优化（1-2 周）
1. 单元测试
2. 集成测试
3. 性能优化

## 📚 参考资料

- [Local Service API](../local-service/docs/API.md)
- [Remote Service API](../remote-service/docs/API.md)
- [WebSocket 协议](../remote-service/docs/WEBSOCKET_PROTOCOL.md)
- [工具架构](../remote-service/docs/TOOL_ARCHITECTURE.md)
- [时序图描述](../../docs/时序图描述.md)
- [提示词规划](../../docs/prompt-planning-and-evaluation.md)

