"""
工具执行器测试
"""

import pytest

from src.modules.tools.executor import ToolExecutor, tool_executor
from src.modules.tools.registry import tool_registry
from src.modules.tools.types import ToolArchitecture, ToolCategory, ToolContext, ToolDefinition, ToolResult


async def dummy_handler(parameters, context):
    """测试用的处理函数"""
    return ToolResult(
        success=True,
        data={"result": "test", "params": parameters},
    )


@pytest.fixture
def test_tool():
    """创建测试工具"""
    tool = ToolDefinition(
        name="test_tool",
        description="测试工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={
            "type": "object",
            "properties": {
                "param1": {"type": "string"},
            },
        },
        handler=dummy_handler,
    )
    return tool


@pytest.mark.asyncio
async def test_execute_tool_success(test_tool):
    """测试成功执行工具"""
    registry = tool_registry
    registry._tools.clear()
    registry.register(test_tool)
    
    executor = ToolExecutor()
    context = ToolContext(workspace_root="/test")
    
    result = await executor.execute(
        tool_name="test_tool",
        parameters={"param1": "value1"},
        context=context,
    )
    
    assert result.success is True
    assert result.data["result"] == "test"
    assert result.data["params"]["param1"] == "value1"


@pytest.mark.asyncio
async def test_execute_tool_not_found():
    """测试工具不存在"""
    executor = ToolExecutor()
    context = ToolContext(workspace_root="/test")
    
    result = await executor.execute(
        tool_name="nonexistent_tool",
        parameters={},
        context=context,
    )
    
    assert result.success is False
    assert "不存在" in result.error


@pytest.mark.asyncio
async def test_execute_tool_no_handler():
    """测试工具没有处理函数"""
    tool = ToolDefinition(
        name="no_handler_tool",
        description="没有处理函数的工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
        handler=None,
    )
    
    registry = tool_registry
    registry._tools.clear()
    registry.register(tool)
    
    executor = ToolExecutor()
    context = ToolContext(workspace_root="/test")
    
    result = await executor.execute(
        tool_name="no_handler_tool",
        parameters={},
        context=context,
    )
    
    assert result.success is False
    assert "没有处理函数" in result.error


@pytest.mark.asyncio
async def test_execute_tool_handler_exception(test_tool):
    """测试处理函数抛出异常"""
    async def error_handler(parameters, context):
        raise ValueError("测试错误")
    
    tool = ToolDefinition(
        name="error_tool",
        description="会出错的工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
        handler=error_handler,
    )
    
    registry = tool_registry
    registry._tools.clear()
    registry.register(tool)
    
    executor = ToolExecutor()
    context = ToolContext(workspace_root="/test")
    
    result = await executor.execute(
        tool_name="error_tool",
        parameters={},
        context=context,
    )
    
    assert result.success is False
    assert "测试错误" in result.error

