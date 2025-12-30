"""
代码搜索工具
"""

from typing import Any, Dict

from ...types import ToolCategory, ToolContext, ToolDefinition, ToolResult, ToolArchitecture
from src.modules.file_system.searcher import CodeSearcher

from src.logger import get_logger

logger = get_logger(__name__)


async def search_code_handler(parameters: Dict[str, Any], context: ToolContext) -> ToolResult:
    """
    代码搜索处理函数
    
    Args:
        parameters: 工具参数
            - pattern: 搜索模式（必需）
            - directory: 搜索目录（可选，默认工作区根目录）
            - file_pattern: 文件模式（可选，如 "*.py"）
            - case_sensitive: 是否区分大小写（可选，默认 false）
            - use_regex: 是否使用正则表达式（可选，默认 false）
            - max_results: 最大结果数（可选，默认 100）
        context: 执行上下文
        
    Returns:
        工具执行结果
    """
    pattern = parameters.get("pattern")
    directory = parameters.get("directory")
    file_pattern = parameters.get("file_pattern")
    case_sensitive = parameters.get("case_sensitive", False)
    use_regex = parameters.get("use_regex", False)
    max_results = parameters.get("max_results", 100)
    
    if not pattern:
        return ToolResult(success=False, error="缺少必需参数: pattern")
    
    try:
        searcher = CodeSearcher()
        
        if directory:
            success, matches, actual_path = await searcher.search_in_directory(
                directory=directory,
                pattern=pattern,
                file_pattern=file_pattern,
                case_sensitive=case_sensitive,
                use_regex=use_regex,
                max_results=max_results,
            )
        else:
            # 如果没有指定目录，在工作区根目录搜索
            from src.config import get_config
            config = get_config()
            success, matches, actual_path = await searcher.search_in_directory(
                directory=str(config.get_workspace_root()),
                pattern=pattern,
                file_pattern=file_pattern,
                case_sensitive=case_sensitive,
                use_regex=use_regex,
                max_results=max_results,
            )
        
        if not success:
            return ToolResult(success=False, error=matches)
        
        logger.info("tool.search_code.success", message="代码搜索成功", pattern=pattern, match_count=len(matches) if matches else 0)
        return ToolResult(
            success=True,
            data={
                "pattern": pattern,
                "matches": matches,
                "count": len(matches) if matches else 0,
            },
        )
    except Exception as e:
        logger.error("tool.search_code.error", message="代码搜索失败", pattern=pattern, error=str(e), exc_info=True)
        return ToolResult(success=False, error=f"代码搜索失败: {str(e)}")


# 工具定义
search_code_tool = ToolDefinition(
    name="search_code",
    description="在代码中搜索文本",
    category=ToolCategory.FILE_OPERATION,
    architecture=ToolArchitecture.LOCAL,
    parameters={
        "type": "object",
        "properties": {
            "pattern": {
                "type": "string",
                "description": "搜索模式",
            },
            "directory": {
                "type": "string",
                "description": "搜索目录（可选，默认工作区根目录）",
            },
            "file_pattern": {
                "type": "string",
                "description": "文件模式（可选，如 \"*.py\"）",
            },
            "case_sensitive": {
                "type": "boolean",
                "description": "是否区分大小写（默认 false）",
                "default": False,
            },
            "use_regex": {
                "type": "boolean",
                "description": "是否使用正则表达式（默认 false）",
                "default": False,
            },
            "max_results": {
                "type": "integer",
                "description": "最大结果数（默认 100）",
                "default": 100,
            },
        },
        "required": ["pattern"],
    },
    handler=search_code_handler,
)

