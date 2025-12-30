"""
工具注册表测试
"""

import pytest

from src.modules.tools.registry import ToolRegistry, tool_registry
from src.modules.tools.types import ToolArchitecture, ToolCategory, ToolDefinition


def test_tool_registry_singleton():
    """测试单例模式"""
    registry1 = ToolRegistry()
    registry2 = ToolRegistry()
    assert registry1 is registry2
    assert registry1 is tool_registry


def test_register_tool():
    """测试注册工具"""
    registry = ToolRegistry()
    
    # 清空注册表
    registry._tools.clear()
    
    tool = ToolDefinition(
        name="test_tool",
        description="测试工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
    )
    
    registry.register(tool)
    assert registry.get("test_tool") is not None
    assert registry.get("test_tool").name == "test_tool"


def test_get_tool():
    """测试获取工具"""
    registry = ToolRegistry()
    registry._tools.clear()
    
    tool = ToolDefinition(
        name="test_tool",
        description="测试工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
    )
    
    registry.register(tool)
    retrieved = registry.get("test_tool")
    assert retrieved is not None
    assert retrieved.name == "test_tool"
    
    # 测试不存在的工具
    assert registry.get("nonexistent_tool") is None


def test_list_all_tools():
    """测试列出所有工具"""
    registry = ToolRegistry()
    registry._tools.clear()
    
    tool1 = ToolDefinition(
        name="tool1",
        description="工具1",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
    )
    
    tool2 = ToolDefinition(
        name="tool2",
        description="工具2",
        category=ToolCategory.CODE_ANALYSIS,
        architecture=ToolArchitecture.STATIC_ANALYSIS,
        parameters={"type": "object", "properties": {}},
    )
    
    registry.register(tool1)
    registry.register(tool2)
    
    all_tools = registry.list_all()
    assert len(all_tools) == 2
    assert "tool1" in all_tools
    assert "tool2" in all_tools


def test_list_by_category():
    """测试按类别列出工具"""
    registry = ToolRegistry()
    registry._tools.clear()
    
    tool1 = ToolDefinition(
        name="tool1",
        description="工具1",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
    )
    
    tool2 = ToolDefinition(
        name="tool2",
        description="工具2",
        category=ToolCategory.CODE_ANALYSIS,
        architecture=ToolArchitecture.STATIC_ANALYSIS,
        parameters={"type": "object", "properties": {}},
    )
    
    registry.register(tool1)
    registry.register(tool2)
    
    file_tools = registry.list_by_category(ToolCategory.FILE_OPERATION)
    assert len(file_tools) == 1
    assert "tool1" in file_tools
    
    analysis_tools = registry.list_by_category(ToolCategory.CODE_ANALYSIS)
    assert len(analysis_tools) == 1
    assert "tool2" in analysis_tools


def test_unregister_tool():
    """测试注销工具"""
    registry = ToolRegistry()
    registry._tools.clear()
    
    tool = ToolDefinition(
        name="test_tool",
        description="测试工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={"type": "object", "properties": {}},
    )
    
    registry.register(tool)
    assert registry.get("test_tool") is not None
    
    result = registry.unregister("test_tool")
    assert result is True
    assert registry.get("test_tool") is None
    
    # 测试注销不存在的工具
    result = registry.unregister("nonexistent_tool")
    assert result is False

