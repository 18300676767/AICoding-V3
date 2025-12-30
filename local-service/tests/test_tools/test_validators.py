"""
工具参数验证器测试
"""

import pytest
from src.modules.tools.validators import validate_tool_parameters
from src.modules.tools.types import ToolDefinition, ToolCategory, ToolArchitecture


@pytest.fixture
def sample_tool():
    """创建示例工具"""
    return ToolDefinition(
        name="test_tool",
        description="测试工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={
            "type": "object",
            "properties": {
                "param1": {"type": "string"},
                "param2": {"type": "integer"},
            },
            "required": ["param1"],
        },
        handler=None,
    )


def test_validate_tool_parameters_valid(sample_tool):
    """测试验证有效参数"""
    parameters = {
        "param1": "value1",
        "param2": 123,
    }
    
    valid, error = validate_tool_parameters(sample_tool, parameters)
    
    assert valid is True
    assert error is None


def test_validate_tool_parameters_missing_required(sample_tool):
    """测试验证缺少必需参数"""
    parameters = {
        "param2": 123,
    }
    
    valid, error = validate_tool_parameters(sample_tool, parameters)
    
    assert valid is False
    assert "缺少必需参数" in error
    assert "param1" in error


def test_validate_tool_parameters_not_dict(sample_tool):
    """测试验证非字典参数"""
    parameters = "not a dict"
    
    valid, error = validate_tool_parameters(sample_tool, parameters)
    
    assert valid is False
    assert "必须是字典类型" in error


def test_validate_tool_parameters_no_required(sample_tool):
    """测试验证无必需参数的工具"""
    tool = ToolDefinition(
        name="test_tool",
        description="测试工具",
        category=ToolCategory.FILE_OPERATION,
        architecture=ToolArchitecture.LOCAL,
        parameters={
            "type": "object",
            "properties": {},
            "required": [],
        },
        handler=None,
    )
    
    parameters = {}
    valid, error = validate_tool_parameters(tool, parameters)
    
    assert valid is True
    assert error is None

