"""
工具参数验证器
"""

from typing import Any, Dict, Optional, Tuple

from pydantic import ValidationError, validate_call

from .types import ToolDefinition

from ...logger import get_logger

logger = get_logger(__name__)


def validate_tool_parameters(tool: ToolDefinition, parameters: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
    """
    验证工具参数
    
    Args:
        tool: 工具定义
        parameters: 工具参数
        
    Returns:
        (是否有效, 错误信息)
    """
    try:
        # TODO: 使用 JSON Schema 验证参数
        # 这里先做基本检查
        if not isinstance(parameters, dict):
            return False, "参数必须是字典类型"
        
        # 检查必需参数
        required_params = tool.parameters.get("required", [])
        for param in required_params:
            if param not in parameters:
                return False, f"缺少必需参数: {param}"
        
        return True, None
    
    except Exception as e:
        logger.error("tool.validator.error", message="参数验证失败", tool_name=tool.name, error=str(e))
        return False, f"参数验证失败: {str(e)}"

