"""
代码结构分析工具
"""

from pathlib import Path
from typing import Any, Dict

from ...types import ToolCategory, ToolContext, ToolDefinition, ToolResult, ToolArchitecture
from ....ast_parser.extractor import RelationshipExtractor
from ....ast_parser.python_parser import PythonASTParser

from src.logger import get_logger

logger = get_logger(__name__)


async def analyze_code_structure_handler(parameters: Dict[str, Any], context: ToolContext) -> ToolResult:
    """
    分析代码结构处理函数
    
    Args:
        parameters: 工具参数
            - file_path: 文件路径（必需）
            - language: 语言类型（可选，默认 python）
        context: 执行上下文
        
    Returns:
        工具执行结果
    """
    file_path = parameters.get("file_path")
    language = parameters.get("language", "python")
    
    if not file_path:
        return ToolResult(success=False, error="缺少必需参数: file_path")
    
    try:
        path = Path(file_path)
        if not path.is_absolute():
            from src.config import get_config
            config = get_config()
            path = config.get_workspace_root() / path
        path = path.resolve()
        
        if not path.exists():
            return ToolResult(success=False, error=f"文件不存在: {file_path}")
        
        # 根据语言选择解析器
        if language == "python":
            parser = PythonASTParser()
        else:
            return ToolResult(success=False, error=f"不支持的语言: {language}")
        
        # 解析文件
        root_node = parser.parse_file(path)
        if not root_node:
            return ToolResult(success=False, error="解析文件失败")
        
        # 提取关系
        extractor = RelationshipExtractor()
        relationships = extractor.extract_all(root_node)
        
        # 构建结构信息
        structure = {
            "file_path": str(path),
            "language": language,
            "ast": root_node.to_dict(),
            "relationships": relationships,
            "statistics": {
                "total_nodes": _count_nodes(root_node),
                "classes": _count_by_type(root_node, "Class"),
                "functions": _count_by_type(root_node, "Function"),
                "variables": _count_by_type(root_node, "Variable"),
            },
        }
        
        logger.info("tool.analyze_code_structure.success", message="代码结构分析成功", file_path=str(path))
        return ToolResult(success=True, data=structure)
    
    except Exception as e:
        logger.error("tool.analyze_code_structure.error", message="代码结构分析失败", file_path=file_path, error=str(e), exc_info=True)
        return ToolResult(success=False, error=f"代码结构分析失败: {str(e)}")


def _count_nodes(node) -> int:
    """统计节点数量"""
    count = 1
    for child in node.children:
        count += _count_nodes(child)
    return count


def _count_by_type(node, node_type: str) -> int:
    """按类型统计节点数量"""
    count = 1 if node.node_type == node_type else 0
    for child in node.children:
        count += _count_by_type(child, node_type)
    return count


# 工具定义
analyze_code_structure_tool = ToolDefinition(
    name="analyze_code_structure",
    description="分析代码结构（类、函数、变量等）",
    category=ToolCategory.CODE_ANALYSIS,
    architecture=ToolArchitecture.STATIC_ANALYSIS,
    parameters={
        "type": "object",
        "properties": {
            "file_path": {
                "type": "string",
                "description": "文件路径",
            },
            "language": {
                "type": "string",
                "description": "语言类型（默认 python）",
                "default": "python",
            },
        },
        "required": ["file_path"],
    },
    handler=analyze_code_structure_handler,
)

