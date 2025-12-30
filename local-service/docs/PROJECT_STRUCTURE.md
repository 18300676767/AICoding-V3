# Local Service 项目结构设计（Python 版本）

## 一、项目定位

### 1.1 核心职责

Local Service 作为三端架构中的中间层，负责：

1. **项目文件操作**：读取、写入、搜索、分析项目文件
2. **代码结构分析**：AST 解析、依赖分析、调用关系提取
3. **本地命令执行**：执行系统命令、脚本
4. **工具执行**：执行各种工具（文件操作、代码分析、验证等）
5. **通信桥梁**：作为 Plugin 和 Remote Service 之间的桥梁
6. **上下文采集**：收集工作区上下文、文件上下文

### 1.2 技术栈

- **语言**：Python >= 3.10
- **Web 框架**：FastAPI
- **数据验证**：Pydantic v2
- **异步支持**：asyncio、httpx
- **WebSocket**：websockets 或 fastapi websockets
- **AST 解析**：ast（标准库）、tree-sitter-python、libcst
- **日志**：structlog

## 二、项目结构设计

### 2.1 目录结构

```
local-service/
├── src/
│   ├── __init__.py
│   ├── main.py                    # FastAPI 应用入口（都是以集成方案不要写业务）
│   ├── config.py                  # 配置管理
│   ├── logger.py                   # 日志模块
│   │
│   ├── api/                        # API 层（控制器）
│   │   ├── __init__.py
│   │   ├── routes/
│   │   │   ├── __init__.py
│   │   │   ├── health.py          # 健康检查
│   │   │   ├── tools.py           # 工具执行 API
│   │   │   ├── files.py            # 文件操作 API
│   │   │   ├── commands.py        # 命令执行 API
│   │   │   └── websocket.py       # WebSocket 路由
│   │   └── middleware/
│   │       ├── __init__.py
│   │       ├── cors.py             # CORS 中间件
│   │       ├── auth.py             # 认证中间件（可选）
│   │       └── logging.py          # 日志中间件
│   │
│   ├── modules/                    # 核心业务模块
│   │   ├── __init__.py
│   │   │
│   │   ├── communication/          # 通信模块
│   │   │   ├── __init__.py
│   │   │   ├── websocket/
│   │   │   │   ├── __init__.py
│   │   │   │   ├── server.py       # WebSocket 服务器
│   │   │   │   ├── handler.py      # 消息处理器
│   │   │   │   └── protocol.py     # 协议定义
│   │   │   └── http/
│   │   │       ├── __init__.py
│   │   │       └── client.py       # HTTP 客户端（调用 Remote Service）
│   │   │
│   │   ├── tools/                  # 工具系统（核心）
│   │   │   ├── __init__.py
│   │   │   ├── registry.py         # 工具注册表（< 200 行）
│   │   │   ├── executor.py         # 工具执行器（< 200 行）
│   │   │   ├── types.py            # 工具类型定义（< 200 行）
│   │   │   ├── validators.py       # 参数验证器（< 200 行）
│   │   │   ├── permissions.py      # 权限检查（< 200 行）
│   │   │   │
│   │   │   ├── builtin/            # 内置工具（每个工具独立文件）
│   │   │   │   ├── __init__.py
│   │   │   │   │
│   │   │   │   ├── file/           # 文件操作工具
│   │   │   │   │   ├── __init__.py
│   │   │   │   │   ├── read_file.py        # < 150 行
│   │   │   │   │   ├── list_files.py       # < 150 行
│   │   │   │   │   ├── search_code.py      # < 150 行
│   │   │   │   │   ├── apply_code_changes.py  # < 200 行
│   │   │   │   │   ├── create_file.py      # < 100 行
│   │   │   │   │   ├── delete_file.py      # < 100 行
│   │   │   │   │   ├── write_file.py       # < 100 行
│   │   │   │   │   ├── backup_file.py      # < 100 行
│   │   │   │   │   └── move_file.py        # < 100 行
│   │   │   │   │
│   │   │   │   ├── analysis/       # 代码分析工具
│   │   │   │   │   ├── __init__.py
│   │   │   │   │   ├── analyze_code_structure.py  # < 200 行
│   │   │   │   │   ├── analyze_code_with_llm.py   # < 200 行
│   │   │   │   │   ├── analyze_context.py         # < 200 行
│   │   │   │   │   ├── get_dependency_graph.py    # < 200 行
│   │   │   │   │   └── get_call_graph.py          # < 200 行
│   │   │   │   │
│   │   │   │   ├── validation/     # 代码验证工具
│   │   │   │   │   ├── __init__.py
│   │   │   │   │   ├── check_syntax.py     # < 200 行
│   │   │   │   │   ├── lint_code.py        # < 200 行
│   │   │   │   │   └── validate_code.py    # < 200 行
│   │   │   │   │
│   │   │   │   ├── exec/           # 执行工具
│   │   │   │   │   ├── __init__.py
│   │   │   │   │   └── execute_command.py  # < 200 行
│   │   │   │   │
│   │   │   │   ├── project/        # 项目工具
│   │   │   │   │   ├── __init__.py
│   │   │   │   │   ├── analyze_project_structure.py  # < 200 行
│   │   │   │   │   └── understand_project.py          # < 200 行
│   │   │   │   │
│   │   │   │   └── graph/          # 图数据库工具（代理）
│   │   │   │       ├── __init__.py
│   │   │   │       ├── read_dependency_graph.py  # < 150 行
│   │   │   │       └── read_call_graph.py        # < 150 行
│   │   │   │
│   │   │   └── chain/              # 任务链工具
│   │   │       ├── __init__.py
│   │   │       ├── task_chain_builder.py    # < 200 行
│   │   │       └── task_chain_executor.py  # < 200 行
│   │   │
│   │   ├── ast_parser/             # AST 解析模块
│   │   │   ├── __init__.py
│   │   │   ├── base.py             # 基础解析器接口（< 100 行）
│   │   │   ├── python_parser.py   # Python AST 解析器（< 200 行）
│   │   │   ├── typescript_parser.py # TypeScript 解析器（< 200 行）
│   │   │   ├── javascript_parser.py # JavaScript 解析器（< 200 行）
│   │   │   └── extractor.py        # 关系提取器（< 200 行）
│   │   │
│   │   ├── file_system/            # 文件系统操作
│   │   │   ├── __init__.py
│   │   │   ├── reader.py           # 文件读取（< 150 行）
│   │   │   ├── writer.py            # 文件写入（< 150 行）
│   │   │   ├── searcher.py         # 代码搜索（< 200 行）
│   │   │   ├── diff_applier.py     # Diff 应用（< 200 行）
│   │   │   └── path_helper.py      # 路径工具（< 150 行）
│   │   │
│   │   ├── executor/               # 命令执行器
│   │   │   ├── __init__.py
│   │   │   ├── command_executor.py # 命令执行（< 200 行）
│   │   │   └── sandbox.py          # 沙箱执行（< 200 行）
│   │   │
│   │   ├── context/                # 上下文采集（M02）
│   │   │   ├── __init__.py
│   │   │   ├── builder.py          # 上下文构建器（< 200 行）
│   │   │   ├── collector.py        # 上下文采集器（< 200 行）
│   │   │   └── workspace.py        # 工作区上下文（< 150 行）
│   │   │
│   │   ├── project/                # 项目管理
│   │   │   ├── __init__.py
│   │   │   ├── snapshot.py         # 项目快照（< 200 行）
│   │   │   └── analyzer.py         # 项目分析器（< 200 行）
│   │   │
│   │   └── plugin_proxy/           # Plugin 工具代理
│   │       ├── __init__.py
│   │       ├── client.py           # Plugin 客户端（< 200 行）
│   │       └── tools.py            # Plugin 工具代理（< 200 行）
│   │
│   ├── models/                     # 数据模型
│   │   ├── __init__.py
│   │   ├── tool.py                 # 工具模型（< 100 行）
│   │   ├── file.py                 # 文件模型（< 100 行）
│   │   └── request.py              # 请求模型（< 100 行）
│   │
│   └── utils/                      # 工具函数
│       ├── __init__.py
│       ├── path.py                 # 路径工具（< 100 行）
│       ├── validation.py           # 验证工具（< 100 行）
│       └── security.py             # 安全工具（< 100 行）
│
├── tests/                          # 测试
│   ├── __init__.py
│   ├── conftest.py                 # pytest 配置
│   ├── test_tools/                 # 工具测试
│   ├── test_api/                   # API 测试
│   └── test_modules/               # 模块测试
│
├── docs/                           # 文档
│   ├── PROJECT_STRUCTURE.md        # 本文档
│   ├── API.md                      # API 文档
│   └── DEVELOPMENT.md              # 开发指南
│
├── requirements.txt                # Python 依赖
├── pyproject.toml                  # 项目配置
├── .env.example                    # 环境变量示例
├── README.md                       # 项目说明
└── start.py                        # 启动脚本
```

### 2.2 模块职责说明

#### 2.2.1 API 层（api/）

**职责**：HTTP/WebSocket 路由和请求处理

**原则**：
- 只负责路由分发，不包含业务逻辑
- 每个路由文件 < 200 行
- 使用依赖注入获取服务实例

#### 2.2.2 工具系统（modules/tools/）

**职责**：工具注册、执行、管理

**原则**：
- 每个工具独立文件，< 200 行
- 工具定义使用 Pydantic 模型
- 工具执行器统一接口

#### 2.2.3 AST 解析器（modules/ast_parser/）

**职责**：代码解析和关系提取

**原则**：
- 每种语言独立解析器
- 统一接口，便于扩展
- 关系提取器独立模块

#### 2.2.4 文件系统（modules/file_system/）

**职责**：文件操作封装

**原则**：
- 每个操作独立文件
- 统一错误处理
- 路径验证和安全检查

#### 2.2.5 通信模块（modules/communication/）

**职责**：与 Plugin 和 Remote Service 通信

**原则**：
- WebSocket 和 HTTP 分离
- 协议定义独立
- 消息处理统一接口

## 三、设计原则

### 3.1 颗粒度原则

1. **单文件 ≤ 200 行**：超过则拆分
2. **单模块 ≤ 1000 行**：超过则拆分模块
3. **每个工具独立文件**：便于测试和维护
4. **每个 API 路由独立文件**：便于管理

### 3.2 集成原则

1. **能集成就集成**：使用标准库和成熟库
2. **避免重复造轮子**：优先使用现有解决方案
3. **统一接口**：相同功能的模块使用统一接口

### 3.3 代码组织原则

1. **职责单一**：每个模块/文件只负责一个功能
2. **依赖注入**：通过构造函数注入依赖
3. **接口抽象**：使用抽象基类定义接口
4. **可测试性**：每个模块都可以独立测试

## 四、与三端架构的集成

### 4.1 与 Plugin 的集成

**通信方式**：WebSocket

**职责**：
- 接收 Plugin 的工具执行请求
- 转发工具执行结果到 Plugin
- 接收 Plugin 的文件操作请求（如保存文件）

### 4.2 与 Remote Service 的集成

**通信方式**：HTTP/WebSocket

**职责**：
- 接收 Remote Service 的工具调用请求
- 执行工具并返回结果
- 转发 Plugin 操作请求到 Remote Service（如需要）

### 4.3 工具执行流程

```
Remote Service
    ↓ HTTP/WebSocket 调用工具
Local Service
    ├─ 执行本地工具（文件操作、代码分析等）
    └─ 转发到 Plugin（文件保存、UI 操作等）
        ↓ WebSocket
    Plugin
```

## 五、实施优先级

### 阶段 1：基础架构（优先级：高）

1. 项目初始化和目录结构
2. 配置管理和日志系统
3. FastAPI 应用骨架
4. 基础 API 路由（健康检查）

### 阶段 2：核心工具系统（优先级：高）

1. 工具注册表
2. 工具执行器
3. 基础文件操作工具（read_file、list_files）
4. 工具执行 API

### 阶段 3：文件操作工具（优先级：高）

1. 文件读写工具
2. 代码搜索工具
3. Diff 应用工具
4. 文件系统封装

### 阶段 4：代码分析工具（优先级：中）

1. AST 解析器基础
2. 代码结构分析工具
3. 依赖关系分析工具
4. 语法检查工具

### 阶段 5：通信集成（优先级：中）

1. WebSocket 服务器
2. Plugin 代理
3. Remote Service 客户端
4. 消息协议实现

### 阶段 6：高级功能（优先级：低）

1. 任务链工具
2. 项目快照
3. 上下文采集
4. 性能优化

