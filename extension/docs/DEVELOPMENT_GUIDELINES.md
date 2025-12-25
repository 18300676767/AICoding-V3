# 开发规范文档

## 核心原则

### 1. 分层开发（Layer Architecture）

项目必须严格遵守分层架构，各层职责清晰，禁止跨层调用。

#### 前端分层结构

```
┌─────────────────────────────────────┐
│         Entry Point (main.js)       │  应用入口，仅负责初始化
└─────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────┐
│         Controllers Layer            │  业务逻辑控制，协调各层
│  - chatController.js                 │  处理用户交互、消息路由
└─────────────────────────────────────┘
         ↓              ↓              ↓
┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│  Services    │ │    Views     │ │    State     │
│  Layer       │ │   Layer      │ │   Layer      │
│              │ │              │ │              │
│  - 外部服务  │ │  - DOM操作   │ │  - 状态管理  │
│  - API调用   │ │  - UI渲染    │ │  - 数据存储  │
└──────────────┘ └──────────────┘ └──────────────┘
         ↓              ↓
┌─────────────────────────────────────┐
│         Utils Layer                 │  纯函数工具，无副作用
│  - formatUtils.js                   │  格式化、转换、验证
│  - messageFormatter.js              │  消息解析、渲染
└─────────────────────────────────────┘
```

#### 后端分层结构

```
┌─────────────────────────────────────┐
│      Extension Entry (extension.ts)  │  扩展入口，注册命令
└─────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────┐
│         UI Layer                    │  Webview 管理
│  - panel.ts                          │  - WebviewPanel
│  - sidebarView.ts                    │  - WebviewView
│  - webviewBase.ts                    │  - 公共逻辑基类
└─────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────┐
│      Communication Layer             │  服务通信
│  - local-service.ts                  │  - HTTP 客户端
│                                      │  - 消息序列化
└─────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────┐
│      Workflows Layer                 │  业务流程
│  - resourceManager.ts                │  - 资源创建
│  - store.ts                          │  - 数据存储
└─────────────────────────────────────┘
```

#### 分层规则

1. **单向依赖**：上层可以依赖下层，下层不能依赖上层
   - ✅ Controller → Service, View, State, Utils
   - ✅ View → Utils
   - ❌ Utils → Controller, Service, View
   - ❌ Service → Controller

2. **禁止跨层调用**：
   - ❌ Controller 直接操作 DOM（应通过 View）
   - ❌ View 直接调用 Service（应通过 Controller）
   - ❌ Utils 包含业务逻辑（应保持纯函数）

3. **职责分离**：
   - **Controller**：业务流程编排、消息路由、状态协调
   - **Service**：外部服务封装、API 调用、数据获取
   - **View**：DOM 操作、UI 渲染、事件绑定
   - **State**：状态存储、状态更新
   - **Utils**：纯函数、工具方法、格式化

### 2. 模块拆分（Module Granularity）

按照功能颗粒度进行模块拆分，每个模块职责单一，高内聚低耦合。

#### 拆分原则

1. **单一职责原则（SRP）**
   - 每个模块只负责一个功能
   - 模块名应清晰表达其职责
   - 避免"万能模块"

2. **功能颗粒度**
   - **细粒度**：单一功能，易于测试和维护
   - **适度拆分**：避免过度拆分导致文件碎片化
   - **合理聚合**：相关功能可以放在同一模块

3. **依赖最小化**
   - 减少模块间依赖
   - 使用接口/契约而非具体实现
   - 通过依赖注入降低耦合

#### 模块拆分示例

##### ✅ 好的拆分

```
utils/
├── formatUtils.js          # 格式化工具（HTML转义、路径规范化）
├── messageFormatter.js     # 消息格式化（Markdown解析、代码块渲染）
└── validationUtils.js      # 验证工具（输入验证、格式检查）

view/
├── chatView.js             # 聊天视图（消息显示、输入框）
├── statusView.js           # 状态视图（连接状态、加载状态）
└── actionView.js           # 操作视图（按钮、操作反馈）

services/
├── vscodeService.js        # VS Code API 封装
├── chatService.js          # 聊天服务（消息发送、接收）
└── fileService.js          # 文件服务（文件操作）
```

##### ❌ 不好的拆分

```
utils/
└── utils.js                # ❌ 所有工具函数混在一起

view/
└── view.js                 # ❌ 所有视图逻辑混在一起

services/
└── service.js              # ❌ 所有服务混在一起
```

#### 模块大小指导

- **小模块（< 100 行）**：单一功能，易于理解
- **中模块（100-300 行）**：相关功能聚合，保持可读性
- **大模块（> 300 行）**：考虑拆分，除非功能高度内聚

### 3. 解耦合策略

#### 依赖注入（Dependency Injection）

```javascript
// ✅ 好的做法：通过参数注入依赖
export function createChatController(vscodeService) {
  // 使用注入的 vscodeService
}

// ❌ 不好的做法：直接导入全局依赖
import { vscodeService } from './services/vscodeService.js';
```

#### 接口抽象（Interface Abstraction）

```typescript
// ✅ 好的做法：定义接口，不依赖具体实现
interface MessageHandler {
  handleMessage(message: any): boolean;
}

// ❌ 不好的做法：直接依赖具体类
class ChatController {
  private handler: ChatMessageHandler; // 硬编码依赖
}
```

#### 事件驱动（Event-Driven）

```javascript
// ✅ 好的做法：通过事件解耦
eventBus.on('message:received', handleMessage);

// ❌ 不好的做法：直接调用
chatController.handleMessage(message);
```

## 代码组织规范

### 文件命名

- **模块文件**：使用 camelCase，如 `chatController.js`
- **工具文件**：使用 camelCase + Utils 后缀，如 `formatUtils.js`
- **类型文件**：使用 PascalCase，如 `WebviewBase.ts`

### 目录结构

```
media/js/
├── controllers/          # 控制器层
│   └── chatController.js
├── services/            # 服务层
│   └── vscodeService.js
├── view/                # 视图层
│   └── chatView.js
├── state/               # 状态层
│   └── chatState.js
├── utils/               # 工具层
│   ├── formatUtils.js
│   └── messageFormatter.js
└── main.js              # 入口文件
```

### 导入顺序

1. 外部依赖（第三方库）
2. 内部服务层
3. 内部视图层
4. 内部状态层
5. 内部工具层

```javascript
// ✅ 好的导入顺序
import { createVscodeService } from './services/vscodeService.js';
import { addChatMessage } from './view/chatView.js';
import { chatState } from './state/chatState.js';
import { escapeHtml } from './utils/formatUtils.js';
```

## 当前项目问题分析

### 问题 1：messageFormatter.js 职责过多

**问题**：
- 包含文本解析、代码块渲染、元信息提取等多个职责
- 文件长度 186 行，接近拆分阈值

**建议**：
```
utils/
├── messageFormatter.js      # 主入口，协调各模块
├── textParser.js             # 文本解析（Markdown、标题、粗体）
├── codeBlockRenderer.js      # 代码块渲染
└── metaExtractor.js          # 元信息提取（语言、文件路径）
```

### 问题 2：chatView.js 混合了多种职责

**问题**：
- 包含 DOM 操作、事件绑定、消息渲染、状态管理
- 部分功能可以拆分

**建议**：
```
view/
├── chatView.js              # 聊天视图主模块
├── messageRenderer.js       # 消息渲染（纯渲染逻辑）
├── actionButtonHandler.js   # 操作按钮处理
└── domHelpers.js            # DOM 辅助函数
```

### 问题 3：chatController.js 直接操作 DOM

**问题**：
- `init()` 方法中直接使用 `document.getElementById`
- 违反了分层原则（Controller 不应直接操作 DOM）

**建议**：
- 将 DOM 查询移到 View 层
- Controller 通过 View 层的方法获取元素

## 改进计划

### 优先级 1：修复分层违规

1. 将 `chatController.js` 中的 DOM 操作移到 View 层
2. 创建 `domHelpers.js` 统一管理 DOM 查询

### 优先级 2：拆分大模块

1. 拆分 `messageFormatter.js`（如果继续增长）
2. 拆分 `chatView.js` 中的职责

### 优先级 3：优化模块依赖

1. 使用依赖注入替代直接导入
2. 定义接口抽象，降低耦合

## 检查清单

在提交代码前，请检查：

- [ ] 是否遵守了分层架构？
- [ ] 是否避免了跨层调用？
- [ ] 模块职责是否单一？
- [ ] 模块大小是否合理（< 300 行）？
- [ ] 依赖关系是否清晰？
- [ ] 是否使用了依赖注入？
- [ ] 文件命名是否符合规范？
- [ ] 导入顺序是否正确？

## 参考资料

- [单一职责原则 (SRP)](https://en.wikipedia.org/wiki/Single-responsibility_principle)
- [依赖注入 (DI)](https://en.wikipedia.org/wiki/Dependency_injection)
- [分层架构模式](https://en.wikipedia.org/wiki/Multitier_architecture)

