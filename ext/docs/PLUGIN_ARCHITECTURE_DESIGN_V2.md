# 插件功能组织架构设计 V2（细粒度拆分版）

## 📋 设计原则

1. **操作场景驱动**：每个操作场景都有独立的处理器
2. **动作级别拆分**：每个具体动作都有独立的动作处理器（< 100 行）
3. **微化拆分**：每个模块 < 200 行，单一职责
4. **可扩展性**：新增操作只需添加新模块，新增动作只需添加动作处理器
5. **组合能力**：通过集成管理器组合模块

## 🎯 核心优化点

### 1. 三层架构（Manager → Handler → Action）
- **Manager**：协调模块内流程（< 200 行）
- **Handler**：处理消息和事件（< 150 行）
- **Action**：处理具体动作（< 100 行）

### 2. 动作级别拆分
参考 `PLUGIN_REFACTORING_PLAN.md` 的拆分方式，将操作细化到动作级别：
- **Diff 动作**：save、cancel、plus、minus、keep、keepall、move、rename、copy、paste
- **文件动作**：save、open、create、delete
- **聊天动作**：submit、cancel、resume
- **Todo 动作**：execute、cancel、retry
- **命令动作**：run、stop
- **工具动作**：call、cancel

### 3. 统一目录结构
每个功能模块都包含：
- `handlers/`：消息处理器
- `actions/`：动作处理器（新增）
- `services/`：业务服务
- `utils/`：工具函数

## 🎯 操作场景清单

### 1. 聊天操作场景
- 输入提交、取消聊天、获取历史、初始化聊天、流式响应处理、历史恢复

### 2. 文件操作场景
- 打开文件、保存文件、读取文件、列出文件、搜索代码、创建文件、删除文件、移动文件

### 3. Diff 操作场景
- 预览 Diff、应用 Diff、拒绝 Diff、验证 Diff、解析 Diff、提取元数据

### 4. Todo 操作场景
- 接收列表、执行任务、取消任务、状态更新、全部完成、依赖解析

### 5. 工作区操作场景
- 生成快照、获取上下文、文件监听、环境快照、项目结构分析

### 6. 会话操作场景
- 创建会话、取消会话、状态管理、资源清理

### 7. UI 操作场景
- 选择区域、显示消息、更新状态、连接检查、按钮操作、输入验证、区域选择、文件打开、模拟历史

### 8. 命令操作场景
- 执行命令、运行构建、回滚、预览命令

### 9. 配置操作场景
- 编辑配置、刷新配置、读取配置、保存配置

### 10. 用户操作场景
- 登录、登出、刷新用户、用户状态管理

### 11. 工具调用场景
- 工具执行、工具结果处理、工具错误处理、流式结果处理、工具调用动作、工具取消动作

### 12. 消息处理场景
- 消息路由、消息序列化、消息验证、消息转换、发送消息动作、接收消息动作

### 13. 编辑器交互场景
- 快捷键触发（Ctrl+Shift+K）、上下文菜单、选中文本处理、光标位置跟踪

### 14. 代码提示场景
- Tab 键触发、代码联想、预览渲染、焦点跟踪、上下文提取、防抖处理

## 🏗️ 细粒度模块设计

### Extension Host (TypeScript)

```
extension/src/
├── core/                              # 核心框架（< 150 行/文件）
│   ├── integration-manager.ts         # 集成管理器
│   ├── module-registry.ts              # 模块注册表
│   ├── event-bus.ts                    # 事件总线
│   ├── dependency-injector.ts          # 依赖注入容器
│   └── types.ts                        # 核心类型定义
│
├── features/                           # 功能模块（每个 < 200 行）
│   │
│   ├── chat/                          # 聊天功能模块
│   │   ├── chat-manager.ts            # 聊天管理器（协调）
│   │   ├── handlers/                  # 聊天处理器（每个 < 150 行）
│   │   │   ├── chat-input-handler.ts  # 输入处理器
│   │   │   ├── chat-cancel-handler.ts # 取消处理器
│   │   │   ├── chat-history-handler.ts# 历史处理器
│   │   │   ├── chat-init-handler.ts   # 初始化处理器
│   │   │   ├── chat-ready-handler.ts  # 就绪状态处理器
│   │   │   └── chat-filter-handler.ts # 过滤提示卡片处理器
│   │   ├── actions/                   # 聊天动作处理器（每个 < 100 行）
│   │   │   ├── chat-submit-action-handler.ts# 提交动作
│   │   │   ├── chat-cancel-action-handler.ts# 取消动作
│   │   │   └── chat-resume-action-handler.ts# 恢复历史动作
│   │   ├── services/                  # 聊天服务（每个 < 150 行）
│   │   │   ├── chat-stream-service.ts # 流式响应服务
│   │   │   ├── chat-history-service.ts# 历史服务
│   │   │   └── chat-state-service.ts  # 状态服务
│   │   └── utils/                     # 聊天工具（每个 < 100 行）
│   │       ├── chat-formatter.ts      # 格式化工具
│   │       └── chat-validator.ts      # 验证工具
│   │
│   ├── file/                          # 文件功能模块
│   │   ├── file-manager.ts            # 文件管理器（协调）
│   │   ├── handlers/                  # 文件处理器（每个 < 150 行）
│   │   │   ├── file-open-handler.ts   # 打开文件处理器
│   │   │   ├── file-save-handler.ts   # 保存文件处理器
│   │   │   ├── file-read-handler.ts   # 读取文件处理器
│   │   │   ├── file-list-handler.ts   # 列出文件处理器
│   │   │   ├── file-search-handler.ts # 搜索文件处理器
│   │   │   ├── file-create-handler.ts # 创建文件处理器
│   │   │   ├── file-delete-handler.ts # 删除文件处理器
│   │   │   ├── file-move-handler.ts   # 移动文件处理器
│   │   │   ├── file-close-handler.ts  # 关闭文件处理器
│   │   │   ├── file-rename-handler.ts # 重命名文件处理器
│   │   │   └── file-copy-handler.ts   # 复制文件处理器
│   │   ├── actions/                   # 文件动作处理器（每个 < 100 行）
│   │   │   ├── file-save-action-handler.ts# 文件保存动作
│   │   │   ├── file-open-action-handler.ts# 文件打开动作
│   │   │   ├── file-create-action-handler.ts# 文件创建动作
│   │   │   └── file-delete-action-handler.ts# 文件删除动作
│   │   ├── services/                  # 文件服务（每个 < 150 行）
│   │   │   ├── file-operation-service.ts# 文件操作服务
│   │   │   └── file-validation-service.ts# 文件验证服务
│   │   └── utils/                     # 文件工具（每个 < 100 行）
│   │       ├── path-resolver.ts       # 路径解析工具
│   │       └── file-validator.ts      # 文件验证工具
│   │
│   ├── diff/                          # Diff 功能模块
│   │   ├── diff-manager.ts            # Diff 管理器（协调）
│   │   ├── handlers/                  # Diff 处理器（每个 < 150 行）
│   │   │   ├── diff-preview-handler.ts# 预览处理器
│   │   │   ├── diff-apply-handler.ts  # 应用处理器
│   │   │   ├── diff-reject-handler.ts# 拒绝处理器
│   │   │   └── diff-validate-handler.ts# 验证处理器
│   │   ├── actions/                   # Diff 动作处理器（每个 < 100 行）
│   │   │   ├── save-action-handler.ts # 保存动作处理器
│   │   │   ├── cancel-action-handler.ts# 取消动作处理器
│   │   │   ├── plus-action-handler.ts # "+" 动作处理器（接受变更）
│   │   │   ├── minus-action-handler.ts# "-" 动作处理器（拒绝变更）
│   │   │   ├── keep-action-handler.ts # keep 动作处理器（保留原内容）
│   │   │   ├── keepall-action-handler.ts# keepall 动作处理器（保留所有）
│   │   │   ├── move-action-handler.ts # 移动动作处理器（文件/行移动）
│   │   │   ├── rename-action-handler.ts# 重命名动作处理器
│   │   │   ├── copy-action-handler.ts # 复制动作处理器
│   │   │   ├── paste-action-handler.ts# 粘贴动作处理器
│   │   │   └── generic-action-handler.ts# 通用动作处理器（扩展用）
│   │   ├── services/                  # Diff 服务（每个 < 150 行）
│   │   │   ├── diff-parser-service.ts # 解析服务
│   │   │   ├── diff-applier-service.ts# 应用服务
│   │   │   └── diff-metadata-service.ts# 元数据服务
│   │   └── utils/                     # Diff 工具（每个 < 100 行）
│   │       ├── diff-parser.ts         # Diff 解析工具
│   │       ├── diff-validator.ts      # Diff 验证工具
│   │       └── diff-extractor.ts      # Diff 提取工具
│   │
│   ├── todo/                          # Todo 功能模块
│   │   ├── todo-manager.ts            # Todo 管理器（协调）
│   │   ├── handlers/                  # Todo 处理器（每个 < 150 行）
│   │   │   ├── todo-list-handler.ts   # 列表处理器
│   │   │   ├── todo-execute-handler.ts# 执行处理器
│   │   │   ├── todo-cancel-handler.ts # 取消处理器
│   │   │   ├── todo-update-handler.ts # 更新处理器
│   │   │   ├── todo-complete-handler.ts# 完成处理器
│   │   │   ├── todo-failed-handler.ts # 失败处理器
│   │   │   └── todo-status-update-handler.ts# 状态更新处理器
│   │   ├── actions/                   # Todo 动作处理器（每个 < 100 行）
│   │   │   ├── todo-execute-action-handler.ts# 执行动作
│   │   │   ├── todo-cancel-action-handler.ts# 取消动作
│   │   │   └── todo-retry-action-handler.ts# 重试动作
│   │   ├── services/                  # Todo 服务（每个 < 150 行）
│   │   │   ├── todo-state-service.ts  # 状态服务
│   │   │   └── todo-dependency-service.ts# 依赖服务
│   │   └── utils/                     # Todo 工具（每个 < 100 行）
│   │       ├── todo-parser.ts         # Todo 解析工具
│   │       └── todo-validator.ts      # Todo 验证工具
│   │
│   ├── workspace/                     # 工作区功能模块
│   │   ├── workspace-manager.ts       # 工作区管理器（协调）
│   │   ├── handlers/                  # 工作区处理器（每个 < 150 行）
│   │   │   ├── snapshot-generate-handler.ts# 快照生成处理器
│   │   │   ├── context-collect-handler.ts# 上下文收集处理器
│   │   │   ├── structure-analyze-handler.ts# 结构分析处理器
│   │   │   ├── env-snapshot-handler.ts# 环境快照处理器
│   │   │   └── workspace-files-handler.ts# 工作区文件处理器
│   │   ├── actions/                   # 工作区动作处理器（每个 < 100 行）
│   │   │   ├── snapshot-generate-action-handler.ts# 生成快照动作
│   │   │   └── context-refresh-action-handler.ts# 刷新上下文动作
│   │   ├── services/                  # 工作区服务（每个 < 150 行）
│   │   │   ├── workspace-context-service.ts# 上下文服务
│   │   │   ├── snapshot-service.ts    # 快照服务
│   │   │   └── file-watcher-service.ts# 文件监听服务
│   │   └── utils/                     # 工作区工具（每个 < 100 行）
│   │       ├── context-builder.ts     # 上下文构建工具
│   │       └── snapshot-builder.ts    # 快照构建工具
│   │
│   ├── session/                       # 会话功能模块
│   │   ├── session-manager.ts         # 会话管理器（协调）
│   │   ├── handlers/                  # 会话处理器（每个 < 150 行）
│   │   │   ├── session-create-handler.ts# 创建处理器
│   │   │   ├── session-cancel-handler.ts# 取消处理器
│   │   │   └── session-cleanup-handler.ts# 清理处理器
│   │   ├── services/                  # 会话服务（每个 < 150 行）
│   │   │   ├── session-state-service.ts# 状态服务
│   │   │   └── session-resource-service.ts# 资源服务
│   │   └── utils/                     # 会话工具（每个 < 100 行）
│   │       └── session-validator.ts   # 会话验证工具
│   │
│   ├── command/                       # 命令功能模块
│   │   ├── command-manager.ts        # 命令管理器（协调）
│   │   ├── handlers/                  # 命令处理器（每个 < 150 行）
│   │   │   ├── command-execute-handler.ts# 执行处理器
│   │   │   ├── command-build-handler.ts# 构建处理器
│   │   │   ├── command-rollback-handler.ts# 回滚处理器
│   │   │   ├── command-preview-handler.ts# 预览处理器
│   │   │   └── command-check-handler.ts# 连接检查处理器
│   │   ├── actions/                   # 命令动作处理器（每个 < 100 行）
│   │   │   ├── command-run-action-handler.ts# 运行命令动作
│   │   │   └── command-stop-action-handler.ts# 停止命令动作
│   │   ├── services/                  # 命令服务（每个 < 150 行）
│   │   │   ├── command-executor-service.ts# 执行服务
│   │   │   └── command-validation-service.ts# 验证服务
│   │   └── utils/                     # 命令工具（每个 < 100 行）
│   │       └── command-validator.ts   # 命令验证工具
│   │
│   ├── config/                        # 配置功能模块
│   │   ├── config-manager.ts          # 配置管理器（协调）
│   │   ├── handlers/                  # 配置处理器（每个 < 150 行）
│   │   │   ├── config-edit-handler.ts # 编辑处理器
│   │   │   ├── config-refresh-handler.ts# 刷新处理器
│   │   │   ├── config-read-handler.ts # 读取处理器
│   │   │   └── config-save-handler.ts # 保存处理器
│   │   ├── services/                  # 配置服务（每个 < 150 行）
│   │   │   └── config-storage-service.ts# 存储服务
│   │   └── utils/                     # 配置工具（每个 < 100 行）
│   │       └── config-validator.ts    # 配置验证工具
│   │
│   ├── user/                          # 用户功能模块
│   │   ├── user-manager.ts            # 用户管理器（协调）
│   │   ├── handlers/                  # 用户处理器（每个 < 150 行）
│   │   │   ├── user-login-handler.ts  # 登录处理器
│   │   │   ├── user-logout-handler.ts # 登出处理器
│   │   │   └── user-refresh-handler.ts# 刷新处理器
│   │   ├── services/                  # 用户服务（每个 < 150 行）
│   │   │   └── user-state-service.ts  # 状态服务
│   │   └── utils/                     # 用户工具（每个 < 100 行）
│   │       └── user-validator.ts      # 用户验证工具
│   │
│   └── tool/                          # 工具调用功能模块
│       ├── tool-manager.ts            # 工具管理器（协调）
│       ├── handlers/                  # 工具处理器（每个 < 150 行）
│       │   ├── tool-execute-handler.ts# 执行处理器
│       │   ├── tool-result-handler.ts # 结果处理器
│       │   ├── tool-error-handler.ts  # 错误处理器
│       │   └── tool-stream-handler.ts # 流式结果处理器
│       ├── actions/                   # 工具动作处理器（每个 < 100 行）
│       │   ├── tool-call-action-handler.ts# 调用工具动作
│       │   └── tool-cancel-action-handler.ts# 取消工具动作
│       ├── services/                  # 工具服务（每个 < 150 行）
│       │   └── tool-executor-service.ts# 执行服务
│       └── utils/                     # 工具工具（每个 < 100 行）
│           └── tool-validator.ts     # 工具验证工具
│   │
│   ├── editor/                        # 编辑器交互功能模块
│   │   ├── editor-manager.ts          # 编辑器管理器（协调）
│   │   ├── handlers/                  # 编辑器处理器（每个 < 150 行）
│   │   │   ├── editor-selection-handler.ts# 选中文本处理器
│   │   │   ├── editor-cursor-handler.ts# 光标位置处理器
│   │   │   ├── editor-context-handler.ts# 编辑器上下文处理器
│   │   │   └── editor-focus-handler.ts# 焦点跟踪处理器
│   │   ├── actions/                   # 编辑器动作处理器（每个 < 100 行）
│   │   │   ├── quick-question-action-handler.ts# 快速问答动作（Ctrl+Shift+K）
│   │   │   ├── context-menu-action-handler.ts# 上下文菜单动作
│   │   │   └── text-selection-action-handler.ts# 文本选择动作
│   │   ├── services/                  # 编辑器服务（每个 < 150 行）
│   │   │   ├── editor-context-service.ts# 编辑器上下文服务
│   │   │   └── editor-selection-service.ts# 选中文本服务
│   │   └── utils/                     # 编辑器工具（每个 < 100 行）
│   │       ├── code-range-detector.ts # 代码范围检测工具
│   │       └── context-extractor.ts   # 上下文提取工具
│   │
│   └── suggestion/                    # 代码提示功能模块
│       ├── suggestion-manager.ts     # 代码提示管理器（协调）
│       ├── handlers/                  # 提示处理器（每个 < 150 行）
│       │   ├── suggestion-trigger-handler.ts# Tab 键触发处理器（检查聚焦时间）
│       │   ├── suggestion-preview-handler.ts# 预览渲染处理器
│       │   ├── suggestion-apply-handler.ts# 应用提示处理器
│       │   ├── suggestion-hide-handler.ts# 隐藏提示处理器
│       │   └── suggestion-focus-handler.ts# 焦点跟踪处理器（3 秒计时）
│       ├── actions/                   # 提示动作处理器（每个 < 100 行）
│       │   ├── suggestion-tab-action-handler.ts# Tab 键动作（验证聚焦时间）
│       │   ├── suggestion-accept-action-handler.ts# 接受提示动作
│       │   └── suggestion-dismiss-action-handler.ts# 取消提示动作
│       ├── services/                  # 提示服务（每个 < 150 行）
│       │   ├── suggestion-generator-service.ts# 提示生成服务
│       │   ├── suggestion-renderer-service.ts# 提示渲染服务
│       │   ├── suggestion-cache-service.ts# 提示缓存服务
│       │   └── suggestion-focus-timer-service.ts# 聚焦计时服务（3 秒计时管理）
│       └── utils/                     # 提示工具（每个 < 100 行）
│           ├── suggestion-formatter.ts# 提示格式化工具
│           └── suggestion-validator.ts# 提示验证工具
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
│   ├── webview/                        # Webview 相关（< 200 行/文件）
│   │   ├── webview-provider.ts         # Webview 提供者基类
│   │   ├── html-generator.ts           # HTML 生成器
│   │   └── resource-manager.ts         # 资源管理器
│   │
│   └── handlers/                       # UI 处理器（每个 < 150 行）
│       ├── ui-selection-handler.ts     # 选择处理器
│       ├── ui-message-handler.ts      # 消息处理器
│       ├── ui-status-handler.ts        # 状态处理器
│       ├── ui-connection-handler.ts     # 连接处理器
│       └── ui-button-handler.ts        # 按钮处理器
│   │
│   └── actions/                        # UI 动作处理器（每个 < 100 行）
│       ├── ui-section-select-action-handler.ts# 区域选择动作
│       ├── ui-file-open-action-handler.ts# 文件打开动作
│       └── ui-mock-history-action-handler.ts# 模拟历史动作
│   │
│   └── keyboard/                       # 快捷键处理（每个 < 150 行）
│       ├── keyboard-manager.ts        # 快捷键管理器
│       ├── keyboard-registry.ts        # 快捷键注册表
│       └── keyboard-handler.ts         # 快捷键处理器
│   │
│   └── context-menu/                   # 上下文菜单（每个 < 150 行）
│       ├── context-menu-manager.ts     # 上下文菜单管理器
│       ├── context-menu-registry.ts    # 上下文菜单注册表
│       └── context-menu-handler.ts     # 上下文菜单处理器
│
├── communication/                      # 通信层（< 200 行/文件）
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
│   ├── protocol/                      # 协议定义（< 150 行/文件）
│   │   ├── local-protocol.ts          # Local Service 协议
│   │   ├── remote-protocol.ts         # Remote Service 协议
│   │   └── message-types.ts           # 消息类型定义
│   │
│   └── handlers/                      # 消息处理器（每个 < 150 行）
│       ├── message-router.ts          # 消息路由
│       ├── message-serializer.ts      # 消息序列化
│       ├── message-validator.ts      # 消息验证
│       └── message-converter.ts        # 消息转换
│   │
│   └── actions/                       # 消息动作处理器（每个 < 100 行）
│       ├── message-send-action-handler.ts# 发送消息动作
│       └── message-receive-action-handler.ts# 接收消息动作
│
├── services/                           # 核心服务（< 150 行/文件）
│   ├── state/                          # 状态管理服务
│   │   ├── state-manager.ts           # 状态管理器
│   │   ├── session-state.ts           # 会话状态
│   │   ├── chat-state.ts              # 聊天状态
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
├── keyboard/                           # 快捷键管理（< 150 行/文件）
│   ├── keyboard-manager.ts            # 快捷键管理器
│   ├── keyboard-registry.ts            # 快捷键注册表
│   └── keyboard-handler.ts             # 快捷键处理器
│
├── context-menu/                       # 上下文菜单（< 150 行/文件）
│   ├── context-menu-manager.ts        # 上下文菜单管理器
│   ├── context-menu-registry.ts        # 上下文菜单注册表
│   └── context-menu-handler.ts         # 上下文菜单处理器
│
└── utils/                              # 工具函数（< 100 行/文件）
    ├── diff-utils.ts                  # Diff 工具
    ├── path-utils.ts                  # 路径工具
    ├── message-formatter.ts           # 消息格式化
    ├── file-diagnostics.ts            # 文件诊断
    └── pre-save-validator.ts          # 保存前验证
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
│   │
│   ├── chat/                         # 聊天模块
│   │   ├── chat-controller.js        # 聊天控制器（< 200 行）
│   │   ├── handlers/                 # 聊天处理器（每个 < 150 行）
│   │   │   ├── input-handler.js      # 输入处理器
│   │   │   ├── cancel-handler.js     # 取消处理器
│   │   │   └── history-handler.js    # 历史处理器
│   │   ├── views/                    # 聊天视图（每个 < 150 行）
│   │   │   ├── chat-view.js          # 聊天视图
│   │   │   └── message-view.js       # 消息视图
│   │   ├── services/                 # 聊天服务（每个 < 150 行）
│   │   │   ├── chat-state.js         # 聊天状态
│   │   │   └── message-renderer.js   # 消息渲染器
│   │   └── utils/                    # 聊天工具（每个 < 100 行）
│   │       └── message-formatter.js  # 消息格式化
│   │
│   ├── diff/                         # Diff 模块
│   │   ├── diff-controller.js       # Diff 控制器（< 200 行）
│   │   ├── handlers/                 # Diff 处理器（每个 < 150 行）
│   │   │   ├── preview-handler.js    # 预览处理器
│   │   │   ├── apply-handler.js      # 应用处理器
│   │   │   └── reject-handler.js     # 拒绝处理器
│   │   ├── views/                    # Diff 视图（每个 < 150 行）
│   │   │   └── diff-view.js          # Diff 视图
│   │   ├── services/                 # Diff 服务（每个 < 150 行）
│   │   │   └── diff-renderer.js      # Diff 渲染器
│   │   └── utils/                    # Diff 工具（每个 < 100 行）
│   │       └── diff-parser.js        # Diff 解析工具
│   │
│   ├── code-block/                   # 代码块模块
│   │   ├── code-block-controller.js  # 代码块控制器（< 200 行）
│   │   ├── handlers/                 # 代码块处理器（每个 < 150 行）
│   │   │   ├── copy-handler.js       # 复制处理器
│   │   │   └── execute-handler.js    # 执行处理器
│   │   ├── views/                    # 代码块视图（每个 < 150 行）
│   │   │   └── code-block-view.js    # 代码块视图
│   │   └── utils/                    # 代码块工具（每个 < 100 行）
│   │       └── code-formatter.js     # 代码格式化
│   │
│   ├── todo/                         # Todo 模块
│   │   ├── todo-controller.js        # Todo 控制器（< 200 行）
│   │   ├── handlers/                 # Todo 处理器（每个 < 150 行）
│   │   │   ├── list-handler.js       # 列表处理器
│   │   │   ├── execute-handler.js    # 执行处理器
│   │   │   └── cancel-handler.js     # 取消处理器
│   │   ├── views/                    # Todo 视图（每个 < 150 行）
│   │   │   └── todo-view.js          # Todo 视图
│   │   └── services/                 # Todo 服务（每个 < 150 行）
│   │       └── todo-state.js         # Todo 状态
│   │
│   └── ui/                           # UI 模块
│       ├── ui-controller.js          # UI 控制器（< 200 行）
│       ├── handlers/                 # UI 处理器（每个 < 150 行）
│       │   ├── selection-handler.js  # 选择处理器
│       │   ├── button-handler.js     # 按钮处理器
│       │   └── input-handler.js      # 输入处理器
│       └── utils/                    # UI 工具（每个 < 100 行）
│           └── dom-utils.js          # DOM 工具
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

## 🔧 编辑器交互与代码提示详细设计

### 1. 快速问答（Ctrl+Shift+K）

**功能描述**：
- 在编辑器中选中代码或光标位置，按 `Ctrl+Shift+K` 触发快速问答
- 弹出气泡界面，支持多行输入
- 自动收集代码上下文（函数签名、类定义、导入语句等）
- 支持快速操作模板（优化代码、添加注释、完善代码、生成测试、解释代码）

**实现模块**：
- `editor/actions/quick-question-action-handler.ts`：处理快捷键触发
- `editor/services/editor-context-service.ts`：收集编辑器上下文
- `editor/utils/code-range-detector.ts`：检测代码块边界
- `editor/utils/context-extractor.ts`：提取函数签名、类定义等

**交互流程**：
```
用户按 Ctrl+Shift+K
    ↓
QuickQuestionActionHandler (检测快捷键)
    ↓
EditorContextService (收集上下文)
    ↓
显示气泡界面（QuickInput 或 Webview）
    ↓
用户输入问题
    ↓
ChatService (发送到 Remote Service)
    ↓
显示代码建议预览（Diff 格式）
    ↓
用户确认/拒绝
```

### 2. 代码提示（Tab 键）

**功能描述**：
- 鼠标聚焦在代码行时，按 `Tab` 键触发代码联想
- 以高透明度方式预览后续代码或多行代码
- 支持函数体生成、类方法生成、API 调用生成、测试用例生成
- 自动检测焦点变化，隐藏预览

**实现模块**：
- `suggestion/handlers/suggestion-trigger-handler.ts`：处理 Tab 键触发
- `suggestion/handlers/suggestion-preview-handler.ts`：渲染高透明度预览
- `suggestion/services/suggestion-generator-service.ts`：生成代码提示
- `suggestion/services/suggestion-renderer-service.ts`：使用装饰器 API 渲染
- `suggestion/services/suggestion-cache-service.ts`：缓存提示结果

**交互流程**：
```
用户鼠标聚焦代码行
    ↓
SuggestionFocusHandler (开始计时，3 秒倒计时)
    ↓
[等待 3 秒，期间如果焦点移开则重置计时器]
    ↓
用户按 Tab 键（3 秒后）
    ↓
SuggestionTriggerHandler (检测 Tab 键，验证聚焦时间是否满 3 秒)
    ↓
EditorContextService (提取当前行上下文)
    ↓
SuggestionGeneratorService (生成代码提示)
    ↓
SuggestionRendererService (高透明度预览)
    ↓
用户按 Tab 接受 / Esc 取消
    ↓
SuggestionApplyHandler (应用代码) / SuggestionHideHandler (隐藏)
```

### 3. 上下文菜单（右击菜单）

**功能描述**：
- 在编辑器中右击，显示上下文菜单
- 菜单项：快速问答、优化代码、添加注释、生成测试等
- 自动收集选中文本和代码上下文

**实现模块**：
- `context-menu/context-menu-handler.ts`：处理上下文菜单点击
- `context-menu/context-menu-registry.ts`：注册菜单项
- `editor/actions/context-menu-action-handler.ts`：处理菜单动作

**交互流程**：
```
用户右击编辑器
    ↓
ContextMenuHandler (显示菜单)
    ↓
用户选择菜单项
    ↓
ContextMenuActionHandler (处理动作)
    ↓
EditorContextService (收集上下文)
    ↓
执行对应功能（快速问答/优化代码等）
```

## 🔧 模块职责详细说明

### 1. Chat Module（聊天模块）

#### 处理器（Handlers）
- **chat-input-handler.ts**：处理用户输入提交
- **chat-cancel-handler.ts**：处理聊天取消请求
- **chat-history-handler.ts**：处理历史记录获取和恢复
- **chat-init-handler.ts**：处理聊天初始化
- **chat-ready-handler.ts**：处理就绪状态变更
- **chat-filter-handler.ts**：处理提示卡片过滤

#### 动作处理器（Actions）
- **chat-submit-action-handler.ts**：提交聊天输入动作
- **chat-cancel-action-handler.ts**：取消聊天动作
- **chat-resume-action-handler.ts**：恢复历史记录动作

#### 服务（Services）
- **chat-stream-service.ts**：处理流式响应
- **chat-history-service.ts**：管理历史记录
- **chat-state-service.ts**：管理聊天状态

### 2. File Module（文件模块）

#### 处理器（Handlers）
- **file-open-handler.ts**：处理文件打开
- **file-save-handler.ts**：处理文件保存
- **file-read-handler.ts**：处理文件读取
- **file-list-handler.ts**：处理文件列表
- **file-search-handler.ts**：处理代码搜索
- **file-create-handler.ts**：处理文件创建
- **file-delete-handler.ts**：处理文件删除
- **file-move-handler.ts**：处理文件移动
- **file-close-handler.ts**：处理文件关闭
- **file-rename-handler.ts**：处理文件重命名
- **file-copy-handler.ts**：处理文件复制

#### 动作处理器（Actions）
- **file-save-action-handler.ts**：文件保存动作
- **file-open-action-handler.ts**：文件打开动作
- **file-create-action-handler.ts**：文件创建动作
- **file-delete-action-handler.ts**：文件删除动作

### 3. Diff Module（Diff 模块）

#### 处理器（Handlers）
- **diff-preview-handler.ts**：处理 Diff 预览
- **diff-apply-handler.ts**：处理 Diff 应用
- **diff-reject-handler.ts**：处理 Diff 拒绝
- **diff-validate-handler.ts**：处理 Diff 验证

#### 动作处理器（Actions）
- **save-action-handler.ts**：保存动作（保存文件）
- **cancel-action-handler.ts**：取消动作（取消变更）
- **plus-action-handler.ts**："+" 动作（接受变更）
- **minus-action-handler.ts**："-" 动作（拒绝变更）
- **keep-action-handler.ts**：keep 动作（保留原内容）
- **keepall-action-handler.ts**：keepall 动作（保留所有）
- **move-action-handler.ts**：移动动作（文件/行移动）
- **rename-action-handler.ts**：重命名动作
- **copy-action-handler.ts**：复制动作
- **paste-action-handler.ts**：粘贴动作
- **generic-action-handler.ts**：通用动作（扩展用）

#### 服务（Services）
- **diff-parser-service.ts**：解析 Diff 格式
- **diff-applier-service.ts**：应用 Diff 变更
- **diff-metadata-service.ts**：提取 Diff 元数据

### 4. Todo Module（Todo 模块）

#### 处理器（Handlers）
- **todo-list-handler.ts**：处理 Todo 列表接收
- **todo-execute-handler.ts**：处理 Todo 执行
- **todo-cancel-handler.ts**：处理 Todo 取消
- **todo-update-handler.ts**：处理 Todo 状态更新
- **todo-complete-handler.ts**：处理 Todo 完成
- **todo-failed-handler.ts**：处理 Todo 失败
- **todo-status-update-handler.ts**：处理 Todo 状态更新

#### 动作处理器（Actions）
- **todo-execute-action-handler.ts**：执行 Todo 动作
- **todo-cancel-action-handler.ts**：取消 Todo 动作
- **todo-retry-action-handler.ts**：重试 Todo 动作

#### 服务（Services）
- **todo-state-service.ts**：管理 Todo 状态
- **todo-dependency-service.ts**：处理 Todo 依赖关系

### 5. Workspace Module（工作区模块）

#### 处理器（Handlers）
- **snapshot-generate-handler.ts**：处理快照生成
- **context-collect-handler.ts**：处理上下文收集
- **structure-analyze-handler.ts**：处理结构分析

#### 服务（Services）
- **workspace-context-service.ts**：收集工作区上下文
- **snapshot-service.ts**：生成和管理快照
- **file-watcher-service.ts**：监听文件变化

### 6. Session Module（会话模块）

#### 处理器（Handlers）
- **session-create-handler.ts**：处理会话创建
- **session-cancel-handler.ts**：处理会话取消
- **session-cleanup-handler.ts**：处理会话清理

#### 服务（Services）
- **session-state-service.ts**：管理会话状态
- **session-resource-service.ts**：管理会话资源

### 7. Command Module（命令模块）

#### 处理器（Handlers）
- **command-execute-handler.ts**：处理命令执行
- **command-build-handler.ts**：处理构建命令
- **command-rollback-handler.ts**：处理回滚命令
- **command-preview-handler.ts**：处理命令预览

### 8. Config Module（配置模块）

#### 处理器（Handlers）
- **config-edit-handler.ts**：处理配置编辑
- **config-refresh-handler.ts**：处理配置刷新
- **config-read-handler.ts**：处理配置读取
- **config-save-handler.ts**：处理配置保存

### 9. User Module（用户模块）

#### 处理器（Handlers）
- **user-login-handler.ts**：处理用户登录
- **user-logout-handler.ts**：处理用户登出
- **user-refresh-handler.ts**：处理用户信息刷新

### 10. Tool Module（工具模块）

#### 处理器（Handlers）
- **tool-execute-handler.ts**：处理工具执行
- **tool-result-handler.ts**：处理工具结果
- **tool-error-handler.ts**：处理工具错误

### 11. Message Module（消息模块）

#### 处理器（Handlers）
- **message-router.ts**：消息路由分发
- **message-serializer.ts**：消息序列化
- **message-validator.ts**：消息验证
- **message-converter.ts**：消息格式转换

### 12. Editor Module（编辑器交互模块）

#### 处理器（Handlers）
- **editor-selection-handler.ts**：处理选中文本
- **editor-cursor-handler.ts**：处理光标位置
- **editor-context-handler.ts**：处理编辑器上下文
- **editor-focus-handler.ts**：处理焦点跟踪

#### 动作处理器（Actions）
- **quick-question-action-handler.ts**：快速问答动作（Ctrl+Shift+K）
- **context-menu-action-handler.ts**：上下文菜单动作（右击菜单）
- **text-selection-action-handler.ts**：文本选择动作

#### 服务（Services）
- **editor-context-service.ts**：收集编辑器上下文（函数签名、类定义、导入语句等）
- **editor-selection-service.ts**：处理选中文本和代码范围识别

### 13. Suggestion Module（代码提示模块）

#### 处理器（Handlers）
- **suggestion-trigger-handler.ts**：处理 Tab 键触发（检查聚焦时间是否满 3 秒）
- **suggestion-preview-handler.ts**：处理预览渲染（高透明度显示）
- **suggestion-apply-handler.ts**：处理应用提示
- **suggestion-hide-handler.ts**：处理隐藏提示
- **suggestion-focus-handler.ts**：处理焦点跟踪和计时（聚焦 3 秒检测）

#### 动作处理器（Actions）
- **suggestion-tab-action-handler.ts**：Tab 键动作（触发代码联想）
- **suggestion-accept-action-handler.ts**：接受提示动作
- **suggestion-dismiss-action-handler.ts**：取消提示动作

#### 服务（Services）
- **suggestion-generator-service.ts**：生成代码提示（函数体、类方法、API调用等）
- **suggestion-renderer-service.ts**：渲染代码预览（使用装饰器或 Webview 覆盖层）
- **suggestion-cache-service.ts**：缓存提示结果（性能优化）
- **suggestion-focus-timer-service.ts**：管理聚焦计时器（3 秒计时，焦点移开时重置）

## 🔄 事件总线设计（细粒度）

### 事件命名规范

**聊天事件**：
- `chat:input` - 聊天输入
- `chat:cancel` - 取消聊天
- `chat:history:get` - 获取历史
- `chat:history:restore` - 恢复历史
- `chat:stream:start` - 流式响应开始
- `chat:stream:data` - 流式响应数据
- `chat:stream:end` - 流式响应结束
- `chat:ready` - 就绪状态变更
- `chat:filter` - 过滤提示卡片
- `chat:action:submit` - 提交动作
- `chat:action:cancel` - 取消动作
- `chat:action:resume` - 恢复历史动作

**文件事件**：
- `file:open` - 打开文件
- `file:save` - 保存文件
- `file:read` - 读取文件
- `file:list` - 列出文件
- `file:search` - 搜索文件
- `file:create` - 创建文件
- `file:delete` - 删除文件
- `file:move` - 移动文件
- `file:close` - 关闭文件
- `file:rename` - 重命名文件
- `file:copy` - 复制文件
- `file:action:save` - 文件保存动作
- `file:action:open` - 文件打开动作
- `file:action:create` - 文件创建动作
- `file:action:delete` - 文件删除动作

**Diff 事件**：
- `diff:preview` - Diff 预览
- `diff:apply` - Diff 应用
- `diff:reject` - Diff 拒绝
- `diff:validate` - Diff 验证
- `diff:action:save` - 保存动作
- `diff:action:cancel` - 取消动作
- `diff:action:plus` - 接受变更动作
- `diff:action:minus` - 拒绝变更动作
- `diff:action:keep` - 保留原内容动作
- `diff:action:keepall` - 保留所有动作
- `diff:action:move` - 移动动作
- `diff:action:rename` - 重命名动作
- `diff:action:copy` - 复制动作
- `diff:action:paste` - 粘贴动作

**Todo 事件**：
- `todo:list` - Todo 列表
- `todo:execute` - 执行 Todo
- `todo:cancel` - 取消 Todo
- `todo:update` - 更新 Todo
- `todo:complete` - 完成 Todo
- `todo:failed` - Todo 失败
- `todo:status:update` - 状态更新
- `todo:all:complete` - 全部完成
- `todo:action:execute` - 执行动作
- `todo:action:cancel` - 取消动作
- `todo:action:retry` - 重试动作

**工作区事件**：
- `workspace:snapshot:generate` - 生成快照
- `workspace:context:collect` - 收集上下文
- `workspace:structure:analyze` - 分析结构
- `workspace:env:snapshot` - 环境快照
- `workspace:files:update` - 工作区文件更新
- `workspace:action:generate-snapshot` - 生成快照动作
- `workspace:action:refresh-context` - 刷新上下文动作

**会话事件**：
- `session:create` - 创建会话
- `session:cancel` - 取消会话
- `session:cleanup` - 清理会话

**命令事件**：
- `command:execute` - 执行命令
- `command:build` - 运行构建
- `command:rollback` - 回滚
- `command:preview` - 预览命令
- `command:check` - 连接检查
- `command:action:run` - 运行命令动作
- `command:action:stop` - 停止命令动作

**配置事件**：
- `config:edit` - 编辑配置
- `config:refresh` - 刷新配置
- `config:read` - 读取配置
- `config:save` - 保存配置

**用户事件**：
- `user:login` - 用户登录
- `user:logout` - 用户登出
- `user:refresh` - 刷新用户

**工具事件**：
- `tool:execute` - 执行工具
- `tool:result` - 工具结果
- `tool:error` - 工具错误
- `tool:stream` - 流式结果
- `tool:action:call` - 调用工具动作
- `tool:action:cancel` - 取消工具动作

**编辑器事件**：
- `editor:selection` - 选中文本
- `editor:cursor:move` - 光标移动
- `editor:focus` - 焦点变化
- `editor:context:change` - 上下文变化
- `editor:action:quick-question` - 快速问答动作（Ctrl+Shift+K）
- `editor:action:context-menu` - 上下文菜单动作
- `editor:action:text-selection` - 文本选择动作

**代码提示事件**：
- `suggestion:focus:start` - 开始聚焦计时
- `suggestion:focus:reset` - 重置聚焦计时（焦点移开）
- `suggestion:focus:ready` - 聚焦时间达到 3 秒，可以触发
- `suggestion:trigger` - 触发提示（Tab 键，需聚焦满 3 秒）
- `suggestion:preview` - 预览提示
- `suggestion:apply` - 应用提示
- `suggestion:hide` - 隐藏提示
- `suggestion:action:tab` - Tab 键动作（验证聚焦时间）
- `suggestion:action:accept` - 接受提示动作
- `suggestion:action:dismiss` - 取消提示动作

## 📊 模块注册示例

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
  
  // 聊天模块
  new ChatManager(),
  new ChatInputHandler(),
  new ChatCancelHandler(),
  new ChatHistoryHandler(),
  new ChatInitHandler(),
  new ChatReadyHandler(),
  new ChatFilterHandler(),
  // 聊天动作处理器
  new ChatSubmitActionHandler(),
  new ChatCancelActionHandler(),
  new ChatResumeActionHandler(),
  // 聊天服务
  new ChatStreamService(),
  new ChatHistoryService(),
  new ChatStateService(),
  
  // 文件模块
  new FileManager(),
  new FileOpenHandler(),
  new FileSaveHandler(),
  new FileReadHandler(),
  new FileListHandler(),
  new FileSearchHandler(),
  new FileCreateHandler(),
  new FileDeleteHandler(),
  new FileMoveHandler(),
  new FileCloseHandler(),
  new FileRenameHandler(),
  new FileCopyHandler(),
  // 文件动作处理器
  new FileSaveActionHandler(),
  new FileOpenActionHandler(),
  new FileCreateActionHandler(),
  new FileDeleteActionHandler(),
  
  // Diff 模块
  new DiffManager(),
  new DiffPreviewHandler(),
  new DiffApplyHandler(),
  new DiffRejectHandler(),
  new DiffValidateHandler(),
  // Diff 动作处理器
  new SaveActionHandler(),
  new CancelActionHandler(),
  new PlusActionHandler(),
  new MinusActionHandler(),
  new KeepActionHandler(),
  new KeepallActionHandler(),
  new MoveActionHandler(),
  new RenameActionHandler(),
  new CopyActionHandler(),
  new PasteActionHandler(),
  new GenericActionHandler(),
  // Diff 服务
  new DiffParserService(),
  new DiffApplierService(),
  new DiffMetadataService(),
  
  // Todo 模块
  new TodoManager(),
  new TodoListHandler(),
  new TodoExecuteHandler(),
  new TodoCancelHandler(),
  new TodoUpdateHandler(),
  new TodoCompleteHandler(),
  new TodoFailedHandler(),
  new TodoStatusUpdateHandler(),
  // Todo 动作处理器
  new TodoExecuteActionHandler(),
  new TodoCancelActionHandler(),
  new TodoRetryActionHandler(),
  // Todo 服务
  new TodoStateService(),
  new TodoDependencyService(),
  
  // 工作区模块
  new WorkspaceManager(),
  new SnapshotGenerateHandler(),
  new ContextCollectHandler(),
  new StructureAnalyzeHandler(),
  new EnvSnapshotHandler(),
  new WorkspaceFilesHandler(),
  // 工作区动作处理器
  new SnapshotGenerateActionHandler(),
  new ContextRefreshActionHandler(),
  // 工作区服务
  new WorkspaceContextService(),
  new SnapshotService(),
  new FileWatcherService(),
  
  // 会话模块
  new SessionManager(),
  new SessionCreateHandler(),
  new SessionCancelHandler(),
  new SessionCleanupHandler(),
  new SessionStateService(),
  new SessionResourceService(),
  
  // 命令模块
  new CommandManager(),
  new CommandExecuteHandler(),
  new CommandBuildHandler(),
  new CommandRollbackHandler(),
  new CommandPreviewHandler(),
  new CommandCheckHandler(),
  // 命令动作处理器
  new CommandRunActionHandler(),
  new CommandStopActionHandler(),
  
  // 配置模块
  new ConfigManager(),
  new ConfigEditHandler(),
  new ConfigRefreshHandler(),
  new ConfigReadHandler(),
  new ConfigSaveHandler(),
  
  // 用户模块
  new UserManager(),
  new UserLoginHandler(),
  new UserLogoutHandler(),
  new UserRefreshHandler(),
  
  // 工具模块
  new ToolManager(),
  new ToolExecuteHandler(),
  new ToolResultHandler(),
  new ToolErrorHandler(),
  new ToolStreamHandler(),
  // 工具动作处理器
  new ToolCallActionHandler(),
  new ToolCancelActionHandler(),
  
  // 消息模块
  new MessageRouter(),
  new MessageSerializer(),
  new MessageValidator(),
  new MessageConverter(),
  // 消息动作处理器
  new MessageSendActionHandler(),
  new MessageReceiveActionHandler(),
  
  // UI 管理器
  new SidebarManager(),
  new PanelManager(),
  // UI 动作处理器
  new UISectionSelectActionHandler(),
  new UIFileOpenActionHandler(),
  new UIMockHistoryActionHandler(),
  
  // 编辑器交互模块
  new EditorManager(),
  new EditorSelectionHandler(),
  new EditorCursorHandler(),
  new EditorContextHandler(),
  new EditorFocusHandler(),
  // 编辑器动作处理器
  new QuickQuestionActionHandler(),
  new ContextMenuActionHandler(),
  new TextSelectionActionHandler(),
  // 编辑器服务
  new EditorContextService(),
  new EditorSelectionService(),
  
  // 代码提示模块
  new SuggestionManager(),
  new SuggestionTriggerHandler(),
  new SuggestionPreviewHandler(),
  new SuggestionApplyHandler(),
  new SuggestionHideHandler(),
  new SuggestionFocusHandler(),
  // 代码提示动作处理器
  new SuggestionTabActionHandler(),
  new SuggestionAcceptActionHandler(),
  new SuggestionDismissActionHandler(),
  // 代码提示服务
  new SuggestionGeneratorService(),
  new SuggestionRendererService(),
  new SuggestionCacheService(),
  new SuggestionFocusTimerService(),
  
  // 快捷键管理
  new KeyboardManager(),
  new KeyboardRegistry(),
  new KeyboardHandler(),
  
  // 上下文菜单管理
  new ContextMenuManager(),
  new ContextMenuRegistry(),
  new ContextMenuHandler(),
]);
```

## 🎯 扩展能力保证

### 1. 新增操作场景
只需添加新的 Handler 模块，注册到集成管理器即可。

### 2. 新增动作
只需添加新的 Action Handler 模块（< 100 行），注册到集成管理器即可。

### 3. 新增功能模块
创建新的功能模块目录，按照相同结构组织（handlers/、actions/、services/、utils/），注册到集成管理器。

### 4. 新增服务
创建新的服务文件，注册到依赖注入容器。

### 5. 新增工具
创建新的工具文件，注册到工具模块。

### 6. 扩展示例
```typescript
// 新增一个 Diff 动作：undo-action-handler.ts
export class UndoActionHandler implements IModule {
  name = 'undo-action-handler';
  async init(context: ModuleContext) {
    context.eventBus.on('diff:action:undo', this.handleUndo.bind(this));
  }
  private async handleUndo(...args: any[]) {
    // 处理撤销动作（< 100 行）
  }
}

// 注册到集成管理器
integrationManager.register(new UndoActionHandler());
```

## 📝 开发规范

### 文件大小限制
- **微模块**：< 100 行（动作处理器、工具函数）
- **小模块**：100-150 行（处理器、服务）
- **中模块**：150-200 行（管理器、控制器）
- **大模块**：> 200 行（需要拆分）

### 模块职责
- **单一职责**：每个模块只做一件事
- **高内聚**：相关功能放在同一模块
- **低耦合**：通过事件总线通信，避免直接依赖

### 命名规范
- **管理器**：`*-manager.ts`
- **处理器**：`*-handler.ts`（处理消息、事件）
- **动作处理器**：`*-action-handler.ts`（处理具体动作）
- **服务**：`*-service.ts`
- **状态**：`*-state.ts`
- **工具**：`*-utils.ts` 或 `*-helper.ts`
- **视图**：`*-view.ts` 或 `*-view.js`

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
4. 实现消息处理器

### 阶段 3：功能模块（4-6 周）
1. 实现 Chat 模块（所有处理器和服务）
2. 实现 File 模块（所有处理器和服务）
3. 实现 Diff 模块（所有处理器和服务）
4. 实现 Todo 模块（所有处理器和服务）
5. 实现 Workspace 模块（所有处理器和服务）
6. 实现 Session 模块（所有处理器和服务）
7. 实现 Command 模块（所有处理器和服务）
8. 实现 Config 模块（所有处理器和服务）
9. 实现 User 模块（所有处理器和服务）
10. 实现 Tool 模块（所有处理器和服务）
11. 实现 Editor 模块（所有处理器和服务）
12. 实现 Suggestion 模块（所有处理器和服务）
13. 实现 Keyboard 管理（快捷键注册和处理）
14. 实现 Context Menu 管理（上下文菜单注册和处理）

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

