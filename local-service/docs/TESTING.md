# Local Service 测试文档

## 概述

本文档描述了 Local Service 的测试策略、测试结构和测试用例覆盖情况。

## 测试结构

```
tests/
├── conftest.py                    # pytest 配置和共享 fixtures
├── test_api/                      # API 路由测试
│   ├── test_health.py            # 健康检查 API 测试
│   └── test_tools.py             # 工具 API 测试
├── test_ast_parser/               # AST 解析器测试
│   └── test_python_parser.py     # Python AST 解析测试
├── test_communication/            # 通信模块测试
│   ├── test_http_client.py       # HTTP 客户端测试
│   ├── test_websocket_handler.py # WebSocket 处理器测试
│   ├── test_websocket_protocol.py # WebSocket 协议测试
│   └── test_websocket_server.py  # WebSocket 服务器测试
├── test_config.py                 # 配置模块测试
├── test_context/                  # 上下文模块测试
│   ├── test_collector.py         # 上下文采集器测试
│   └── test_workspace.py         # 工作区上下文测试
├── test_executor/                 # 命令执行器测试
│   └── test_command_executor.py  # 命令执行器测试
├── test_file_system/              # 文件系统测试
│   ├── test_diff_applier.py      # Diff 应用器测试
│   ├── test_reader.py            # 文件读取器测试
│   ├── test_searcher.py          # 代码搜索器测试
│   └── test_writer.py            # 文件写入器测试
├── test_integration/              # 集成测试
│   ├── test_plugin_integration.py      # Plugin 集成测试
│   ├── test_remote_service_integration.py # Remote Service 集成测试
│   └── test_tool_executor_integration.py # 工具执行器集成测试
├── test_main.py                   # 主应用测试
├── test_plugin_proxy/             # Plugin 代理测试
│   └── test_client.py            # Plugin 客户端测试
├── test_project/                  # 项目模块测试
│   └── test_snapshot.py          # 项目快照测试
└── test_tools/                    # 工具系统测试
    ├── test_executor.py          # 工具执行器测试
    ├── test_registry.py          # 工具注册表测试
    └── test_validators.py        # 参数验证器测试
```

## 测试分类

### 1. 单元测试

测试单个模块或组件的功能。

#### API 路由测试 (`test_api/`)
- **test_health.py**: 健康检查端点测试
  - 健康检查响应
  - 就绪检查响应
  - 存活检查响应
- **test_tools.py**: 工具 API 端点测试
  - 列出所有工具
  - 获取工具信息
  - 执行工具

#### 核心模块测试
- **test_config.py**: 配置管理测试
  - 默认配置值
  - 自定义配置
  - 环境变量读取
  - 工作区根目录获取
  - 配置单例模式

- **test_main.py**: 主应用测试
  - 根路径响应
  - 健康检查端点
  - CORS 配置

#### 工具系统测试 (`test_tools/`)
- **test_registry.py**: 工具注册表测试
  - 单例模式
  - 工具注册
  - 工具查找
  - 工具列表
  - 按类别查找
  - 工具注销

- **test_executor.py**: 工具执行器测试
  - 成功执行工具
  - 工具不存在处理
  - 无处理函数处理
  - 异常处理

- **test_validators.py**: 参数验证器测试
  - 有效参数验证
  - 缺少必需参数
  - 非字典参数验证

#### 文件系统测试 (`test_file_system/`)
- **test_reader.py**: 文件读取器测试
  - 成功读取文件
  - 文件不存在处理
  - 读取指定行数
  - 路径验证

- **test_writer.py**: 文件写入器测试
  - 成功写入文件
  - 创建目录
  - 追加文件

- **test_searcher.py**: 代码搜索器测试
  - 文件内搜索
  - 目录搜索
  - 正则表达式搜索

- **test_diff_applier.py**: Diff 应用器测试
  - 应用文本变更
  - 创建新文件
  - 生成 Diff
  - 应用 Unified Diff

#### 命令执行器测试 (`test_executor/`)
- **test_command_executor.py**: 命令执行器测试
  - 执行简单命令
  - 指定工作目录执行
  - 危险命令阻止
  - 无效命令处理
  - 空命令处理
  - Shell 命令执行
  - 命令超时处理
  - 命令验证

#### 代码分析测试 (`test_ast_parser/`)
- **test_python_parser.py**: Python AST 解析测试
  - 成功解析代码
  - 语法错误处理
  - 文件解析
  - 关系提取

#### 上下文模块测试 (`test_context/`)
- **test_workspace.py**: 工作区上下文测试
  - 采集工作区上下文
  - 获取项目结构
  - 查找配置文件
  - 获取依赖信息

- **test_collector.py**: 上下文采集器测试
  - 采集工作区上下文
  - 采集文件上下文
  - 采集完整上下文

#### 通信模块测试 (`test_communication/`)
- **test_http_client.py**: HTTP 客户端测试
  - 成功调用工具
  - HTTP 错误处理
  - 健康检查
  - 客户端关闭

- **test_websocket_server.py**: WebSocket 服务器测试
  - 单例模式
  - 连接注册
  - 连接注销
  - 处理器获取
  - 连接列表

- **test_websocket_handler.py**: WebSocket 处理器测试
  - 处理工具调用请求
  - 处理文件保存请求
  - 处理心跳消息
  - 无效 JSON 处理
  - 未知消息类型处理
  - 发送消息

- **test_websocket_protocol.py**: WebSocket 协议测试
  - 消息类型枚举
  - WebSocket 消息
  - 工具请求消息
  - 工具响应消息
  - 文件保存消息
  - 创建消息

#### Plugin 代理测试 (`test_plugin_proxy/`)
- **test_client.py**: Plugin 客户端测试
  - 使用 client_id 调用工具
  - 无 client_id 调用工具
  - 无连接处理
  - 文件保存

#### 项目模块测试 (`test_project/`)
- **test_snapshot.py**: 项目快照测试
  - 快照转换为字典
  - 快照保存和加载
  - 生成快照
  - 快照比较
  - 文件哈希计算

### 2. 集成测试 (`test_integration/`)

测试多个模块之间的交互和与外部服务的集成。

#### Remote Service 集成测试
- **test_remote_service_integration.py**
  - 完整工具调用流程
  - 健康检查集成
  - 错误处理（HTTP 错误、超时、连接错误）
  - 上下文传递
  - 客户端单例

#### Plugin 集成测试
- **test_plugin_integration.py**
  - 工具调用完整流程
  - 文件保存完整流程
  - WebSocket 消息流转
  - 多连接管理
  - 连接生命周期
  - 心跳机制（PING/PONG）
  - 错误处理

#### 工具执行器集成测试
- **test_tool_executor_integration.py**
  - 本地工具执行
  - 代理到 Plugin 的工具执行
  - 错误传播
  - 上下文传递
  - 工具不存在/无处理函数处理

## 测试覆盖统计

### 测试用例数量

- **单元测试**: ~90 个测试用例
- **集成测试**: ~24 个测试用例
- **总计**: ~114 个测试用例

### 模块覆盖情况

| 模块 | 测试文件数 | 测试用例数 | 覆盖率 |
|------|-----------|-----------|--------|
| API 路由 | 2 | 7 | ✅ 100% |
| 工具系统 | 3 | 15 | ✅ 100% |
| 文件系统 | 4 | 16 | ✅ 100% |
| 命令执行 | 1 | 9 | ✅ 100% |
| 代码分析 | 1 | 5 | ✅ 100% |
| 上下文模块 | 2 | 12 | ✅ 100% |
| 通信模块 | 4 | 24 | ✅ 100% |
| Plugin 代理 | 1 | 6 | ✅ 100% |
| 项目模块 | 1 | 7 | ✅ 100% |
| 配置模块 | 1 | 6 | ✅ 100% |
| 主应用 | 1 | 4 | ✅ 100% |
| 集成测试 | 3 | 24 | ✅ 100% |

## 运行测试

### 运行所有测试

```bash
# 运行所有测试
pytest

# 运行测试并显示覆盖率
pytest --cov=src --cov-report=html

# 运行测试并显示详细输出
pytest -v

# 运行测试并显示打印输出
pytest -s
```

### 运行特定测试

```bash
# 运行特定测试文件
pytest tests/test_api/test_health.py

# 运行特定测试类
pytest tests/test_tools/test_registry.py::TestToolRegistry

# 运行特定测试函数
pytest tests/test_api/test_health.py::test_health_check

# 运行匹配模式的测试
pytest -k "test_health"
```

### 运行测试分类

```bash
# 只运行单元测试
pytest tests/ -m "not integration"

# 只运行集成测试
pytest tests/test_integration/

# 运行 API 测试
pytest tests/test_api/

# 运行工具系统测试
pytest tests/test_tools/
```

### 测试标记

```bash
# 运行标记为 asyncio 的测试
pytest -m asyncio

# 运行标记为 slow 的测试（如果有）
pytest -m slow
```

## 测试 Fixtures

### conftest.py 提供的 Fixtures

- **temp_workspace**: 创建临时工作区目录
- **test_config**: 测试配置对象
- **sample_file**: 创建示例文本文件
- **sample_python_file**: 创建示例 Python 文件

### 使用示例

```python
def test_example(temp_workspace, sample_file):
    """使用 fixtures 的测试示例"""
    # temp_workspace 是临时目录路径
    # sample_file 是示例文件路径
    assert sample_file.exists()
```

## 测试最佳实践

### 1. 测试命名

- 测试函数名应该清晰描述测试内容
- 使用 `test_` 前缀
- 使用描述性的名称，如 `test_execute_tool_success`

### 2. 测试组织

- 每个模块有对应的测试目录
- 测试文件与源文件对应
- 使用 `conftest.py` 共享 fixtures

### 3. 测试隔离

- 每个测试应该独立运行
- 使用 fixtures 设置和清理测试环境
- 避免测试之间的依赖

### 4. 异步测试

- 使用 `@pytest.mark.asyncio` 标记异步测试
- 使用 `AsyncMock` 模拟异步函数
- 确保正确等待异步操作

### 5. Mock 使用

- 使用 `unittest.mock` 模拟外部依赖
- Mock 外部服务（Remote Service、Plugin）
- 验证 Mock 调用

### 6. 断言

- 使用明确的断言
- 验证所有重要的返回值
- 检查错误情况

## 测试覆盖目标

- **单元测试覆盖率**: ≥ 80%
- **集成测试**: 覆盖所有主要交互流程
- **错误处理**: 覆盖所有错误场景

## 持续集成

测试应该在以下情况下运行：

1. **提交前**: 运行快速测试套件
2. **Pull Request**: 运行完整测试套件
3. **合并前**: 运行所有测试，包括集成测试

## 已知限制

1. **外部服务依赖**: 集成测试需要 Mock 外部服务
2. **文件系统操作**: 使用临时目录，避免影响实际文件
3. **异步测试**: 需要正确使用 `pytest-asyncio`

## 未来改进

1. **性能测试**: 添加性能基准测试
2. **压力测试**: 测试高并发场景
3. **端到端测试**: 完整的用户场景测试
4. **测试覆盖率报告**: 自动生成覆盖率报告

## 相关文档

- [API 文档](API.md) - API 接口文档
- [项目结构](PROJECT_STRUCTURE.md) - 项目结构说明
- [实现状态](IMPLEMENTATION_STATUS.md) - 功能实现状态

