"""
场景化工具注册
注册场景化提示词工具（code_generation_tool, code_analysis_tool, qa_tool）
"""

from tool.src.modules.prompt.scenario_tools import get_scenario_tools

# 所有场景化工具
SCENARIO_TOOLS = get_scenario_tools()


def get_scenario_tool_definitions() -> list[dict]:
    """
    获取所有场景化工具定义（用于工具管理器）
    
    Returns:
        场景化工具定义列表
    """
    return SCENARIO_TOOLS

