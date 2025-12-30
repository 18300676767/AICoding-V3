"""
语法检查工具
"""

import ast
from pathlib import Path
from typing import Any, Dict, List

from ...types import ToolCategory, ToolContext, ToolDefinition, ToolResult, ToolArchitecture

from src.logger import get_logger

logger = get_logger(__name__)


async def check_syntax_handler(parameters: Dict[str, Any], context: ToolContext) -> ToolResult:
    """
    语法检查处理函数
    
    Args:
        parameters: 工具参数
            - file_path: 文件路径（可选，与 content 二选一）
            - content: 代码内容（可选，与 file_path 二选一）
            - language: 语言类型（可选，默认 python）
        context: 执行上下文
        
    Returns:
        工具执行结果
    """
    file_path = parameters.get("file_path")
    content = parameters.get("content")
    language = parameters.get("language", "python")
    
    if not file_path and not content:
        return ToolResult(success=False, error="必须提供 file_path 或 content 之一")
    
    try:
        # 获取代码内容
        if file_path:
            path = Path(file_path)
            if not path.is_absolute():
                from src.config import get_config
                config = get_config()
                path = config.get_workspace_root() / path
            path = path.resolve()
            
            if not path.exists():
                return ToolResult(success=False, error=f"文件不存在: {file_path}")
            
            with open(path, "r", encoding="utf-8") as f:
                content = f.read()
        else:
            path = None
        
        # 根据语言检查语法
        if language == "python":
            errors = _check_python_syntax(content, path)
        else:
            return ToolResult(success=False, error=f"不支持的语言: {language}")
        
        # 构建结果
        result = {
            "valid": len(errors) == 0,
            "errors": errors,
            "file_path": str(path) if path else None,
            "language": language,
        }
        
        if errors:
            logger.warning("tool.check_syntax.errors", message="语法检查发现错误", file_path=str(path) if path else None, error_count=len(errors))
        else:
            logger.info("tool.check_syntax.success", message="语法检查通过", file_path=str(path) if path else None)
        
        return ToolResult(success=True, data=result)
    
    except Exception as e:
        logger.error("tool.check_syntax.error", message="语法检查失败", file_path=file_path, error=str(e), exc_info=True)
        return ToolResult(success=False, error=f"语法检查失败: {str(e)}")


def _check_python_syntax(content: str, file_path: Path = None) -> List[Dict[str, Any]]:
    """检查 Python 语法"""
    errors = []
    
    try:
        ast.parse(content, filename=str(file_path) if file_path else "<string>")
    except SyntaxError as e:
        errors.append({
            "type": "SyntaxError",
            "message": e.msg,
            "line": e.lineno,
            "column": e.offset,
            "text": e.text,
        })
    except Exception as e:
        errors.append({
            "type": type(e).__name__,
            "message": str(e),
            "line": 0,
            "column": 0,
        })
    
    return errors


# 工具定义
check_syntax_tool = ToolDefinition(
    name="check_syntax",
    description="检查代码语法错误",
    category=ToolCategory.CODE_VALIDATION,
    architecture=ToolArchitecture.STATIC_ANALYSIS,
    parameters={
        "type": "object",
        "properties": {
            "file_path": {
                "type": "string",
                "description": "文件路径（与 content 二选一）",
            },
            "content": {
                "type": "string",
                "description": "代码内容（与 file_path 二选一）",
            },
            "language": {
                "type": "string",
                "description": "语言类型（默认 python）",
                "default": "python",
            },
        },
        "required": [],
    },
    handler=check_syntax_handler,
)

