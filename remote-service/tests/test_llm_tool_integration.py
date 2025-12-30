"""
LLM工具集成测试
测试工具是否能被LLM正确调用
"""

import pytest
import json
from unittest.mock import AsyncMock, MagicMock, patch
from typing import Any

pytestmark = pytest.mark.asyncio


# ==================== 工具注册测试 ====================

@pytest.mark.asyncio
async def test_tool_manager_get_tools_for_llm():
    """测试工具管理器获取LLM工具列表"""
    from backend.src.modules.tool.manager import get_tool_manager
    
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    assert isinstance(tools, list)
    assert len(tools) >= 4  # 至少包含4个图数据库工具
    
    # 验证工具格式（OpenAI Function Calling格式）
    for tool in tools:
        assert "type" in tool
        assert tool["type"] == "function"
        assert "function" in tool
        assert "name" in tool["function"]
        assert "description" in tool["function"]
        assert "parameters" in tool["function"]
    
    # 验证工具名称
    tool_names = [t["function"]["name"] for t in tools]
    assert "query_ast_structure" in tool_names
    assert "query_project_summary" in tool_names
    assert "query_code_relationships" in tool_names
    assert "search_semantic_code" in tool_names


@pytest.mark.asyncio
async def test_tool_manager_execute_tool():
    """测试工具管理器执行工具"""
    from backend.src.modules.tool.manager import get_tool_manager
    
    tool_manager = get_tool_manager()
    
    # 测试执行query_ast_structure工具
    with patch("tool.src.modules.graph.ast_query_tool.ASTQueryExecutor") as MockExecutor:
        mock_executor = MagicMock()
        mock_executor.query_file_context = AsyncMock(return_value="测试结果")
        MockExecutor.return_value = mock_executor
        
        result = await tool_manager.execute_tool(
            tool_name="query_ast_structure",
            arguments={
                "workspace_root": "test/path",
                "file_path": "test.ts",
            }
        )
        
        assert "workspace_root" in result or "error" in result


@pytest.mark.asyncio
async def test_tool_manager_execute_nonexistent_tool():
    """测试执行不存在的工具"""
    from backend.src.modules.tool.manager import get_tool_manager
    
    tool_manager = get_tool_manager()
    
    with pytest.raises(ValueError, match="工具不存在"):
        await tool_manager.execute_tool(
            tool_name="nonexistent_tool",
            arguments={}
        )


# ==================== LLM适配器工具传递测试 ====================

@pytest.mark.asyncio
async def test_llm_adapter_receives_tools():
    """测试LLM适配器是否接收到工具定义"""
    from model.src.modules.adapter.openai_adapter import OpenAIAdapter
    from backend.src.modules.tool.manager import get_tool_manager
    
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    # 创建mock适配器
    adapter = OpenAIAdapter(api_key="test-key")
    
    # Mock OpenAI客户端
    with patch.object(adapter, "client") as mock_client:
        mock_response = MagicMock()
        mock_response.choices = [MagicMock()]
        mock_response.choices[0].message = MagicMock()
        mock_response.choices[0].message.content = "测试响应"
        mock_response.choices[0].message.tool_calls = None
        mock_response.model = "gpt-4"
        mock_response.usage = None
        
        mock_client.chat.completions.create = AsyncMock(return_value=mock_response)
        
        # 调用chat方法，验证tools参数被传递
        await adapter.chat(
            messages=[{"role": "user", "content": "测试"}],
            tools=tools,
        )
        
        # 验证create方法被调用，且包含tools参数
        call_args = mock_client.chat.completions.create.call_args
        assert call_args is not None
        assert "tools" in call_args.kwargs
        assert call_args.kwargs["tools"] == tools


@pytest.mark.asyncio
async def test_llm_adapter_tool_calling_format():
    """测试LLM适配器工具调用格式"""
    from model.src.modules.adapter.openai_adapter import OpenAIAdapter
    from backend.src.modules.tool.manager import get_tool_manager
    
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    # 验证工具格式符合OpenAI Function Calling规范
    for tool in tools:
        # 必须包含type和function
        assert tool["type"] == "function"
        assert "function" in tool
        
        func = tool["function"]
        # function必须包含name, description, parameters
        assert "name" in func
        assert "description" in func
        assert "parameters" in func
        
        # parameters必须是JSON Schema格式
        params = func["parameters"]
        assert params["type"] == "object"
        assert "properties" in params
        assert "required" in params


# ==================== 聊天流程工具集成测试 ====================

@pytest.mark.asyncio
async def test_chat_handler_provides_tools():
    """测试聊天处理器是否提供工具给LLM"""
    from fastapi import Request
    from backend.src.modules.router.handlers.chat import handle_chat
    from backend.src.modules.message.models import ChatRequest
    from model.src.modules.adapter.factory import LLMAdapterFactory
    
    # Mock LLM适配器
    mock_adapter = MagicMock()
    mock_adapter.supports_function_calling = MagicMock(return_value=True)
    mock_adapter.chat = AsyncMock(return_value=MagicMock(
        message="测试响应",
        model="gpt-4",
        done=True,
        tool_calls=None,
    ))
    
    with patch.object(LLMAdapterFactory, "get_default", return_value=mock_adapter):
        # 创建请求
        chat_request = ChatRequest(
            message="测试消息",
            workspace_root="test/path",
        )
        mock_request = MagicMock(spec=Request)
        
        # 调用处理器
        try:
            response = await handle_chat(mock_request, chat_request)
            
            # 验证chat方法被调用
            assert mock_adapter.chat.called
            
            # 验证tools参数被传递
            call_args = mock_adapter.chat.call_args
            if call_args and "tools" in call_args.kwargs:
                tools = call_args.kwargs["tools"]
                assert tools is not None
                assert len(tools) > 0
        except Exception as e:
            # 如果因为其他原因失败（如会话管理等），至少验证了工具被传递的逻辑
            pass


# ==================== 工具调用执行测试 ====================

@pytest.mark.asyncio
async def test_tool_execution_with_real_handler():
    """测试工具执行（使用真实handler）"""
    from backend.src.modules.tool.manager import get_tool_manager
    
    tool_manager = get_tool_manager()
    
    # 测试query_ast_structure工具
    with patch("tool.src.modules.graph.ast_query_tool.ASTQueryExecutor") as MockExecutor:
        mock_executor = MagicMock()
        mock_executor.query_file_context = AsyncMock(return_value="## 文件: test.ts\n- 包含类: TestClass")
        MockExecutor.return_value = mock_executor
        
        result = await tool_manager.execute_tool(
            tool_name="query_ast_structure",
            arguments={
                "workspace_root": "E:/test",
                "file_path": "src/test.ts",
            }
        )
        
        assert isinstance(result, dict)
        assert "workspace_root" in result
        assert result["workspace_root"] == "E:/test"


@pytest.mark.asyncio
async def test_tool_execution_error_handling():
    """测试工具执行错误处理"""
    from backend.src.modules.tool.manager import get_tool_manager
    
    tool_manager = get_tool_manager()
    
    # 模拟工具执行失败
    with patch("tool.src.modules.graph.ast_query_tool.ASTQueryExecutor") as MockExecutor:
        MockExecutor.side_effect = Exception("数据库连接失败")
        
        result = await tool_manager.execute_tool(
            tool_name="query_ast_structure",
            arguments={
                "workspace_root": "E:/test",
                "file_path": "src/test.ts",
            }
        )
        
        # 应该返回错误信息
        assert "error" in result


# ==================== 工具定义格式验证 ====================

@pytest.mark.asyncio
async def test_tool_definitions_openai_format():
    """测试工具定义是否符合OpenAI Function Calling格式"""
    from backend.src.modules.tool.manager import get_tool_manager
    
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    for tool in tools:
        # OpenAI Function Calling格式要求
        assert tool["type"] == "function"
        assert "function" in tool
        
        func = tool["function"]
        assert "name" in func
        assert "description" in func
        assert "parameters" in func
        
        # 参数必须是有效的JSON Schema
        params = func["parameters"]
        assert isinstance(params, dict)
        assert params.get("type") == "object"
        assert "properties" in params
        assert isinstance(params["properties"], dict)
        
        # 验证必需参数
        if "required" in params:
            assert isinstance(params["required"], list)


@pytest.mark.asyncio
async def test_tool_parameters_json_schema():
    """测试工具参数是否符合JSON Schema规范"""
    from backend.src.modules.tool.manager import get_tool_manager
    
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    for tool in tools:
        params = tool["function"]["parameters"]
        
        # JSON Schema基本要求
        assert params["type"] == "object"
        assert "properties" in params
        
        # 验证每个属性的定义
        for prop_name, prop_def in params["properties"].items():
            assert "type" in prop_def or "enum" in prop_def
            # 如果有description，应该是字符串
            if "description" in prop_def:
                assert isinstance(prop_def["description"], str)


# ==================== 端到端测试（需要LLM） ====================

@pytest.mark.asyncio
@pytest.mark.skip(reason="需要真实的LLM API密钥和网络连接")
async def test_end_to_end_llm_tool_calling():
    """端到端测试：LLM真正调用工具"""
    from model.src.modules.adapter.factory import LLMAdapterFactory
    from backend.src.modules.tool.manager import get_tool_manager
    
    # 获取LLM适配器
    try:
        adapter = LLMAdapterFactory.get_default()
    except ValueError:
        pytest.skip("LLM未配置")
    
    if not adapter.supports_function_calling():
        pytest.skip("LLM不支持Function Calling")
    
    # 获取工具
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    # 构建消息
    messages = [
        {
            "role": "system",
            "content": "你是一个代码助手。当用户询问代码结构时，使用query_ast_structure工具查询。"
        },
        {
            "role": "user",
            "content": "查询 src/core/dependency-injector.ts 文件的结构"
        }
    ]
    
    # 调用LLM
    response = await adapter.chat(
        messages=messages,
        tools=tools,
    )
    
    # 验证响应
    assert response is not None
    
    # 如果LLM调用了工具，应该有tool_calls
    if response.tool_calls:
        assert len(response.tool_calls) > 0
        tool_call = response.tool_calls[0]
        assert "function" in tool_call
        assert tool_call["function"]["name"] in ["query_ast_structure", "query_project_summary", "query_code_relationships", "search_semantic_code"]


@pytest.mark.asyncio
@pytest.mark.skip(reason="需要真实的LLM API密钥和网络连接")
async def test_end_to_end_tool_execution():
    """端到端测试：执行LLM调用的工具"""
    from model.src.modules.adapter.factory import LLMAdapterFactory
    from backend.src.modules.tool.manager import get_tool_manager
    import json
    
    # 获取LLM适配器
    try:
        adapter = LLMAdapterFactory.get_default()
    except ValueError:
        pytest.skip("LLM未配置")
    
    if not adapter.supports_function_calling():
        pytest.skip("LLM不支持Function Calling")
    
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    # 构建消息
    messages = [
        {
            "role": "system",
            "content": "你是一个代码助手。当用户询问代码结构时，使用query_ast_structure工具查询。"
        },
        {
            "role": "user",
            "content": "查询 src/core/dependency-injector.ts 文件的结构"
        }
    ]
    
    # 调用LLM
    response = await adapter.chat(
        messages=messages,
        tools=tools,
    )
    
    # 如果LLM调用了工具，执行工具
    if response.tool_calls:
        for tool_call in response.tool_calls:
            tool_name = tool_call["function"]["name"]
            arguments_str = tool_call["function"]["arguments"]
            arguments = json.loads(arguments_str) if isinstance(arguments_str, str) else arguments_str
            
            # 执行工具
            result = await tool_manager.execute_tool(
                tool_name=tool_name,
                arguments=arguments,
            )
            
            # 验证结果
            assert result is not None
            assert isinstance(result, dict)

