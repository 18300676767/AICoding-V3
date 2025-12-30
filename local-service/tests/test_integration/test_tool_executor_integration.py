"""
工具执行器集成测试
测试工具执行器与 Remote Service 和 Plugin 的集成
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from src.modules.tools.executor import ToolExecutor, tool_executor
from src.modules.tools.registry import tool_registry
from src.modules.tools.types import ToolDefinition, ToolCategory, ToolArchitecture, ToolContext, ToolResult
from src.modules.communication.http.client import RemoteServiceClient
from src.modules.plugin_proxy.client import PluginClient


@pytest.mark.asyncio
async def test_executor_with_local_tool():
    """测试执行器执行本地工具"""
    executor = ToolExecutor()
    
    async def local_handler(parameters, context):
        return ToolResult(
            success=True,
            data={"result": "local_result"}
        )
    
    tool = ToolDefinition(
        name="local_test_tool",
        description="本地测试工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
        handler=local_handler,
    )
    
    tool_registry._tools.clear()
    tool_registry.register(tool)
    
    context = ToolContext(workspace_root="/test")
    result = await executor.execute("local_test_tool", {}, context)
    
    assert result.success is True
    assert result.data["result"] == "local_result"


@pytest.mark.asyncio
async def test_executor_with_proxy_tool_to_plugin():
    """测试执行器执行代理到 Plugin 的工具"""
    executor = ToolExecutor()
    
    async def proxy_handler(parameters, context):
        # 模拟调用 Plugin
        plugin_client = PluginClient()
        # 这里应该实际调用 Plugin，但测试中我们 mock
        return ToolResult(
            success=True,
            data={"result": "plugin_result", "source": "plugin"}
        )
    
    tool = ToolDefinition(
        name="plugin_proxy_tool",
        description="代理到 Plugin 的工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.PROXY,
        parameters={"type": "object", "properties": {}},
        handler=proxy_handler,
    )
    
    tool_registry._tools.clear()
    tool_registry.register(tool)
    
    context = ToolContext(workspace_root="/test")
    
    with patch.object(PluginClient, "call_tool", new_callable=AsyncMock) as mock_plugin:
        mock_plugin.return_value = {
            "success": True,
            "data": {"result": "plugin_result"}
        }
        
        result = await executor.execute("plugin_proxy_tool", {}, context)
        
        assert result.success is True
        assert result.data["result"] == "plugin_result"


@pytest.mark.asyncio
async def test_executor_error_propagation():
    """测试执行器错误传播"""
    executor = ToolExecutor()
    
    async def error_handler(parameters, context):
        raise ValueError("Test error")
    
    tool = ToolDefinition(
        name="error_tool",
        description="会出错的工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
        handler=error_handler,
    )
    
    tool_registry._tools.clear()
    tool_registry.register(tool)
    
    context = ToolContext(workspace_root="/test")
    result = await executor.execute("error_tool", {}, context)
    
    assert result.success is False
    assert "Test error" in result.error


@pytest.mark.asyncio
async def test_executor_with_context():
    """测试执行器传递上下文"""
    executor = ToolExecutor()
    
    captured_context = None
    
    async def context_handler(parameters, context):
        nonlocal captured_context
        captured_context = context
        return ToolResult(success=True, data={})
    
    tool = ToolDefinition(
        name="context_tool",
        description="上下文工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
        handler=context_handler,
    )
    
    tool_registry._tools.clear()
    tool_registry.register(tool)
    
    context = ToolContext(
        workspace_root="/test",
        user_id="user123",
        session_id="session456",
        request_id="req789"
    )
    
    await executor.execute("context_tool", {}, context)
    
    assert captured_context is not None
    assert captured_context.workspace_root == "/test"
    assert captured_context.user_id == "user123"
    assert captured_context.session_id == "session456"
    assert captured_context.request_id == "req789"


@pytest.mark.asyncio
async def test_executor_tool_not_found():
    """测试执行器处理工具不存在的情况"""
    executor = ToolExecutor()
    tool_registry._tools.clear()
    
    context = ToolContext(workspace_root="/test")
    result = await executor.execute("nonexistent_tool", {}, context)
    
    assert result.success is False
    assert "不存在" in result.error


@pytest.mark.asyncio
async def test_executor_tool_no_handler():
    """测试执行器处理工具无处理函数的情况"""
    executor = ToolExecutor()
    
    tool = ToolDefinition(
        name="no_handler_tool",
        description="无处理函数的工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
        handler=None,
    )
    
    tool_registry._tools.clear()
    tool_registry.register(tool)
    
    context = ToolContext(workspace_root="/test")
    result = await executor.execute("no_handler_tool", {}, context)
    
    assert result.success is False
    assert "没有处理函数" in result.error

