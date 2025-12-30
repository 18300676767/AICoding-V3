# LLM工具集成测试文档

## 概述

本测试套件验证图数据库和向量数据库工具是否能被LLM正确识别和调用。

## 测试覆盖

### 1. 工具管理器测试 (`test_llm_tool_integration.py`)

#### ✅ 工具注册测试
- `test_tool_manager_get_tools_for_llm`: 验证工具管理器能正确获取工具列表
- 验证工具格式符合OpenAI Function Calling规范
- 验证所有4个工具（query_ast_structure, query_project_summary, query_code_relationships, search_semantic_code）都被注册

#### ✅ 工具执行测试
- `test_tool_manager_execute_tool`: 验证工具管理器能执行工具
- `test_tool_manager_execute_nonexistent_tool`: 验证执行不存在工具时的错误处理

#### ✅ LLM适配器集成测试
- `test_llm_adapter_receives_tools`: 验证LLM适配器能接收工具定义
- `test_llm_adapter_tool_calling_format`: 验证工具格式符合LLM要求

#### ✅ 聊天流程集成测试
- `test_chat_handler_provides_tools`: 验证聊天处理器将工具传递给LLM
- `test_tool_execution_with_real_handler`: 验证工具执行流程
- `test_tool_execution_error_handling`: 验证工具执行错误处理

#### ✅ 工具定义格式验证
- `test_tool_definitions_openai_format`: 验证工具定义符合OpenAI Function Calling格式
- `test_tool_parameters_json_schema`: 验证工具参数符合JSON Schema规范

### 2. 端到端测试 (`test_llm_tool_calling_e2e.py`)

#### ⏸️ 需要LLM API密钥的测试（已跳过）
- `test_llm_can_see_tools`: 测试LLM能否看到工具定义
- `test_llm_calls_query_ast_structure`: 测试LLM能否调用query_ast_structure工具
- `test_llm_tool_execution_flow`: 测试完整的工具调用和执行流程

#### ✅ 格式验证测试（无需LLM）
- `test_tool_format_for_llm`: 验证工具格式是否适合LLM Function Calling

## 运行测试

### 运行所有集成测试

```bash
# 运行所有集成测试（包括mock测试）
pytest tests/test_llm_tool_integration.py -v

# 运行格式验证测试
pytest tests/test_llm_tool_calling_e2e.py::test_tool_format_for_llm -v
```

### 运行端到端测试（需要LLM API密钥）

```bash
# 设置环境变量
export OPENAI_API_KEY="your-api-key"
# 或
export OLLAMA_BASE_URL="http://localhost:11434"

# 运行端到端测试
pytest tests/test_llm_tool_calling_e2e.py -v -s
```

### 快速验证工具注册

```bash
# 直接运行测试脚本（无需pytest）
python tests/test_llm_tool_calling_e2e.py
```

## 测试结果

### 当前状态

- ✅ **11个测试通过**（工具注册、格式验证、LLM集成）
- ⏸️ **2个测试跳过**（需要LLM API密钥的端到端测试）
- ✅ **工具管理器初始化成功**（4个工具已注册）

### 工具列表

1. **query_ast_structure**: 查询代码结构信息（文件、类、函数的AST结构）
2. **query_project_summary**: 查询项目整体概述、技术架构、技术选型等信息
3. **query_code_relationships**: 查询代码关系信息（函数调用关系、文件依赖关系、影响范围等）
4. **search_semantic_code**: 基于向量数据库进行语义搜索，查找功能相似或实现模式相似的代码

## 集成状态

### ✅ 已完成

1. **工具实现**: 4个工具已实现
2. **工具注册**: 工具已注册到工具管理器
3. **LLM集成**: 工具已集成到聊天流程，会传递给LLM
4. **格式验证**: 工具定义符合OpenAI Function Calling格式
5. **错误处理**: 工具执行错误处理已实现

### ⏳ 待验证（需要LLM API密钥）

1. **LLM工具识别**: LLM能否看到工具定义
2. **LLM工具调用**: LLM能否正确调用工具
3. **工具执行流程**: 完整的工具调用→执行→结果返回流程

## 关键代码位置

### 工具管理器
- `backend/src/modules/tool/manager.py`: 工具管理器，负责工具注册和执行

### 聊天流程集成
- `backend/src/modules/router/handlers/chat.py`: 聊天处理器，将工具传递给LLM

### 工具定义
- `tool/src/modules/registry/graph_tools.py`: 工具注册表
- `tool/src/modules/graph/*.py`: 图数据库工具实现
- `tool/src/modules/vector/*.py`: 向量数据库工具实现

## 注意事项

1. **LLM支持**: 只有支持Function Calling的LLM适配器才会接收工具定义
2. **工具执行**: 工具执行需要访问图数据库和向量数据库，测试中使用了mock
3. **端到端测试**: 需要真实的LLM API密钥才能运行完整的端到端测试

## 下一步

1. 配置LLM API密钥，运行端到端测试验证LLM能否真正调用工具
2. 实现工具调用的结果处理和反馈机制
3. 优化工具描述，提高LLM调用工具的准确性

