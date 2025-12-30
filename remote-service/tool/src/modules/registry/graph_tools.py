"""
图数据库工具注册
注册所有图数据库相关的工具
"""

from tool.src.modules.graph.ast_query_tool import TOOL_DEFINITION as AST_QUERY_TOOL
from tool.src.modules.graph.project_query_tool import TOOL_DEFINITION as PROJECT_QUERY_TOOL
from tool.src.modules.graph.relationship_query_tool import TOOL_DEFINITION as RELATIONSHIP_QUERY_TOOL
from tool.src.modules.vector.semantic_search_tool import TOOL_DEFINITION as SEMANTIC_SEARCH_TOOL
from tool.src.modules.vector.search_semantic_tool import TOOL_DEFINITION as SEARCH_SEMANTIC_TOOL

# 所有图数据库和向量数据库工具
GRAPH_VECTOR_TOOLS = [
    AST_QUERY_TOOL,
    PROJECT_QUERY_TOOL,
    RELATIONSHIP_QUERY_TOOL,
    SEMANTIC_SEARCH_TOOL,  # 保留旧工具以保持兼容性
    SEARCH_SEMANTIC_TOOL,  # 新的通用语义搜索工具
]


def get_graph_vector_tools() -> list[dict]:
    """
    获取所有图数据库和向量数据库工具定义
    
    Returns:
        工具定义列表
    """
    return GRAPH_VECTOR_TOOLS

