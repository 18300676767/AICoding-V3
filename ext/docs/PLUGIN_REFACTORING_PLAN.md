# 插件架构重构方案

## 📋 问题分析

### 当前问题

1. **大文件过多**
   - `sidebarView.ts`: 1964 行
   - `panel.ts`: 1304 行
   - `local-service.ts`: 688 行
   - `webviewBase.ts`: 598 行

2. **职责混合**
   - UI 管理、消息处理、业务逻辑、状态管理混在一起
   - 难以测试和维护
   - 代码复用性差

3. **开发难度高**
   - 新功能需要在大文件中定位和修改
   - 容易引入副作用
   - 代码审查困难

## 🎯 重构目标

1. **模块化**：每个文件 < 300 行，单一职责
2. **可组合**：通过集成管理器组合小模块
3. **易扩展**：新增功能只需添加小模块
4. **易测试**：每个模块可独立测试
5. **跨语言支持**：适用于 TypeScript、JavaScript、HTML、CSS

## 🏗️ 新架构设计

### 核心概念：集成管理器（Integration Manager）

集成管理器负责：
- 注册和发现模块
- 模块生命周期管理
- 模块间通信协调
- 依赖注入

### 架构层次

```
┌─────────────────────────────────────────────────────────┐
│              Integration Manager (集成管理器)            │
│  - 模块注册表                                            │
│  - 生命周期管理                                          │
│  - 事件总线                                              │
│  - 依赖注入容器                                          │
└─────────────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────────────┐
│              Feature Modules (功能模块)                 │
│  每个模块 < 300 行，单一职责                             │
└─────────────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────────────┐
│              Core Services (核心服务)                  │
│  - Webview 管理                                          │
│  - 通信服务                                              │
│  - 状态管理                                              │
└─────────────────────────────────────────────────────────┘
```

## 📁 目录结构设计

### TypeScript/JavaScript 后端（Extension Host）

```
extension/src/
├── core/                          # 核心框架
│   ├── integration-manager.ts     # 集成管理器（< 200 行）
│   ├── module-registry.ts         # 模块注册表（< 150 行）
│   ├── event-bus.ts               # 事件总线（< 150 行）
│   └── dependency-injector.ts     # 依赖注入（< 150 行）
│
├── ui/                            # UI 层
│   ├── managers/                  # UI 管理器
│   │   ├── sidebar-manager.ts    # 侧边栏管理器（< 200 行）
│   │   ├── panel-manager.ts      # 面板管理器（< 200 行）
│   │   └── webview-base.ts       # Webview 基类（< 200 行）
│   │
│   ├── handlers/                 # 消息处理器（每个 < 150 行）
│   │   ├── chat-handler.ts       # 聊天消息处理
│   │   ├── file-handler.ts       # 文件操作处理
│   │   ├── diff-handler.ts       # Diff 处理
│   │   ├── snapshot-handler.ts   # 快照处理
│   │   ├── save-action-handler.ts         # 文件保存操作处理
│   │   ├── cancel-action-handler.ts       # 取消操作处理
│   │   ├── plus-action-handler.ts         # "+" 操作处理
│   │   ├── minus-action-handler.ts        # "-" 操作处理
│   │   ├── keep-action-handler.ts         # keep 操作处理
│   │   ├── keepall-action-handler.ts      # keepall 操作处理
│   │   ├── move-action-handler.ts         # 文件/行移动操作处理
│   │   ├── rename-action-handler.ts       # 重命名操作处理
│   │   ├── copy-action-handler.ts         # 复制操作处理
│   │   ├── paste-action-handler.ts        # 粘贴操作处理
│   │   └── generic-action-handler.ts      # 其他通用或复合操作处理（扩展用）

│   ├── file-handlers/                     # 文件相关处理（进一步细分）
│   │   ├── file-open-handler.ts           # 打开文件处理
│   │   ├── file-close-handler.ts          # 关闭文件处理
│   │   ├── file-create-handler.ts         # 创建文件处理
│   │   └── file-delete-handler.ts         # 删除文件处理

│   ├── diff-handlers/                     # Diff 相关处理微模块
│   │   ├── diff-apply-handler.ts          # 应用 Diff 处理
│   │   └── diff-validate-handler.ts       # 校验 Diff 处理

│   ├── chat-handlers/                     # 聊天相关微模块
│   │   └── chat-input-handler.ts          # 聊天输入处理
│   │
│   ├── services/                 # UI 服务（每个 < 200 行）
│   │   ├── history-service.ts    # 历史记录服务
│   │   ├── state-service.ts      # 状态管理服务
│   │   └── workspace-service.ts  # 工作区服务
│   │
│   └── utils/                    # UI 工具（每个 < 100 行）
│       ├── message-formatter.ts  # 消息格式化
│       ├── history-builder.ts    # 历史记录构建
│       └── workspace-context.ts  # 工作区上下文
│
├── communication/                # 通信层
│   ├── local-service.ts          # 本地服务客户端（拆分后 < 300 行）
│   ├── remote-service.ts         # 远程服务客户端（< 200 行）
│   └── message-serializer.ts     # 消息序列化（< 150 行）
│
├── features/                      # 功能模块（每个 < 300 行）
│   ├── chat/                     # 聊天功能
│   │   ├── chat-manager.ts       # 聊天管理器
│   │   ├── chat-handler.ts       # 聊天处理器
│   │   └── chat-state.ts          # 聊天状态
│   │
│   ├── diff/                     # Diff 功能
│   │   ├── diff-manager.ts       # Diff 管理器
│   │   ├── diff-applier.ts       # Diff 应用器
│   │   └── diff-validator.ts     # Diff 验证器
│   │
│   └── snapshot/                 # 快照功能
│       ├── snapshot-manager.ts   # 快照管理器
│       └── snapshot-generator.ts # 快照生成器
│
└── extension.ts                   # 入口文件（< 200 行）
```

### HTML/CSS/JavaScript 前端（Webview）

```
extension/media/
├── core/                          # 前端核心
│   ├── integration-manager.js    # 前端集成管理器（< 200 行）
│   ├── module-loader.js          # 模块加载器（< 150 行）
│   └── event-bus.js              # 前端事件总线（< 150 行）
│
├── modules/                       # 前端功能模块
│   ├── chat/                     # 聊天模块
│   │   ├── chat-controller.js   # 聊天控制器（< 200 行）
│   │   ├── chat-view.js         # 聊天视图（< 200 行）
│   │   └── chat-state.js        # 聊天状态（< 150 行）
│   │
│   ├── diff/                     # Diff 模块
│   │   ├── diff-controller.js   # Diff 控制器（< 200 行）
│   │   ├── diff-renderer.js     # Diff 渲染器（< 200 行）
│   │   └── diff-actions.js      # Diff 操作（< 150 行）
│   │
│   └── workspace/                # 工作区模块
│       ├── workspace-controller.js
│       └── workspace-view.js
│
├── services/                      # 前端服务
│   ├── vscode-service.js        # VS Code API 封装（< 200 行）
│   ├── message-service.js       # 消息服务（< 150 行）
│   └── storage-service.js        # 存储服务（< 150 行）
│
├── views/                         # 视图组件
│   ├── chat-view.js             # 聊天视图（< 200 行）
│   ├── diff-view.js             # Diff 视图（< 200 行）
│   └── code-block-view.js       # 代码块视图（< 150 行）
│
├── utils/                         # 工具函数
│   ├── format-utils.js          # 格式化工具（< 150 行）
│   ├── dom-utils.js             # DOM 工具（< 150 行）
│   └── validation-utils.js      # 验证工具（< 100 行）
│
└── styles/                        # 样式文件
    ├── base.css                 # 基础样式
    ├── chat.css                 # 聊天样式
    ├── diff.css                 # Diff 样式
    └── components.css           # 组件样式
```

## 🔧 实现方案

### 1. 集成管理器接口

```typescript
// core/integration-manager.ts
export interface IModule {
  name: string;
  version: string;
  dependencies?: string[];
  init?(context: ModuleContext): Promise<void>;
  destroy?(): Promise<void>;
}

export interface ModuleContext {
  eventBus: EventBus;
  injector: DependencyInjector;
  registry: ModuleRegistry;
}

export class IntegrationManager {
  private modules: Map<string, IModule> = new Map();
  private registry: ModuleRegistry;
  private eventBus: EventBus;
  private injector: DependencyInjector;

  // 注册模块
  register(module: IModule): void;
  
  // 初始化所有模块
  async initialize(): Promise<void>;
  
  // 获取模块
  getModule<T extends IModule>(name: string): T | undefined;
  
  // 销毁所有模块
  async destroy(): Promise<void>;
}
```

### 2. 模块示例：聊天处理器

```typescript
// ui/handlers/chat-handler.ts (< 150 行)
import { IModule, ModuleContext } from '../../core/integration-manager';
import { EventBus } from '../../core/event-bus';

export class ChatHandler implements IModule {
  name = 'chat-handler';
  version = '1.0.0';
  dependencies = ['history-service', 'workspace-service'];

  private eventBus: EventBus;
  private historyService: any;
  private workspaceService: any;

  async init(context: ModuleContext): Promise<void> {
    this.eventBus = context.eventBus;
    this.historyService = context.injector.get('history-service');
    this.workspaceService = context.injector.get('workspace-service');
    
    // 注册消息处理器
    this.eventBus.on('message:chat-input', this.handleChatInput.bind(this));
  }

  private async handleChatInput(message: any): Promise<void> {
    // 处理聊天输入逻辑（< 50 行）
  }

  async destroy(): Promise<void> {
    this.eventBus.off('message:chat-input', this.handleChatInput);
  }
}
```

### 3. 侧边栏管理器重构

```typescript
// ui/managers/sidebar-manager.ts (< 200 行)
import { IntegrationManager } from '../../core/integration-manager';
import { WebviewBase } from './webview-base';

export class SidebarManager extends WebviewBase {
  private integrationManager: IntegrationManager;

  constructor(extensionUri: vscode.Uri, view: vscode.WebviewView) {
    super(extensionUri);
    this.integrationManager = new IntegrationManager();
    this.setupModules();
  }

  private setupModules(): void {
    // 注册所有功能模块
    this.integrationManager.register(new ChatHandler());
    this.integrationManager.register(new FileHandler());
    this.integrationManager.register(new DiffHandler());
    // ... 其他模块
  }

  async handleMessage(message: unknown): Promise<boolean> {
    // 通过事件总线分发消息
    return this.integrationManager.eventBus.emit('message:received', message);
  }
}
```

### 4. 前端集成管理器（JavaScript）

```javascript
// media/core/integration-manager.js (< 200 行)
class IntegrationManager {
  constructor() {
    this.modules = new Map();
    this.eventBus = new EventBus();
  }

  register(module) {
    this.modules.set(module.name, module);
  }

  async initialize() {
    // 按依赖顺序初始化模块
    const sortedModules = this.topologicalSort();
    for (const module of sortedModules) {
      await module.init({ eventBus: this.eventBus });
    }
  }

  getModule(name) {
    return this.modules.get(name);
  }
}

// 使用示例
const manager = new IntegrationManager();
manager.register(new ChatController());
manager.register(new DiffController());
await manager.initialize();
```

## 📊 重构对比

### 重构前（sidebarView.ts: 1964 行）

```typescript
class SidebarWebviewManager {
  // 所有功能混在一起
  private handleGeminiChatInput() { /* 200+ 行 */ }
  private handleApplyWorkspaceChange() { /* 150+ 行 */ }
  private handleOpenFileInEditor() { /* 100+ 行 */ }
  // ... 20+ 个方法
}
```

### 重构后

```
ui/managers/sidebar-manager.ts          (< 200 行)
ui/handlers/chat-handler.ts             (< 150 行)
ui/handlers/file-handler.ts             (< 150 行)
ui/handlers/diff-handler.ts             (< 150 行)
ui/services/history-service.ts          (< 200 行)
ui/services/workspace-service.ts        (< 200 行)
ui/utils/message-formatter.ts           (< 100 行)
```

## ✅ 优势

1. **开发简单**：每个模块职责单一，易于理解
2. **易于扩展**：新增功能只需添加新模块
3. **易于测试**：每个模块可独立测试
4. **易于维护**：修改影响范围小
5. **代码复用**：模块可在不同场景复用
6. **跨语言支持**：TypeScript、JavaScript、HTML、CSS 都适用

## 🚀 迁移计划

### 阶段 1：核心框架（1-2 周）
1. 实现集成管理器
2. 实现模块注册表
3. 实现事件总线
4. 实现依赖注入

### 阶段 2：拆分 UI 层（2-3 周）
1. 拆分 `sidebarView.ts` → 多个 handler
2. 拆分 `panel.ts` → 多个 handler
3. 提取公共服务（history、workspace、state）

### 阶段 3：拆分通信层（1 周）
1. 拆分 `local-service.ts` → 多个服务模块
2. 提取消息序列化

### 阶段 4：前端重构（2-3 周）
1. 实现前端集成管理器
2. 拆分前端模块
3. 重构样式文件

### 阶段 5：测试和优化（1-2 周）
1. 单元测试
2. 集成测试
3. 性能优化

## 📝 开发规范

### 模块大小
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
- **工具**：`*-utils.ts` 或 `*-helper.ts`

## 🔍 示例：聊天功能重构

### 重构前
- `sidebarView.ts` 中包含 200+ 行的聊天处理逻辑

### 重构后
```
features/chat/
├── chat-manager.ts          # 聊天管理器（协调各组件）
├── chat-handler.ts          # 消息处理（处理聊天输入）
├── chat-state.ts            # 状态管理（历史记录、当前会话）
└── chat-service.ts          # 业务服务（调用后端 API）
```

每个文件 < 200 行，职责清晰，易于测试和维护。

## 📚 参考资料

- [单一职责原则 (SRP)](https://en.wikipedia.org/wiki/Single-responsibility_principle)
- [依赖注入 (DI)](https://en.wikipedia.org/wiki/Dependency_injection)
- [事件驱动架构](https://en.wikipedia.org/wiki/Event-driven_architecture)
- [模块化架构](https://en.wikipedia.org/wiki/Modular_programming)

