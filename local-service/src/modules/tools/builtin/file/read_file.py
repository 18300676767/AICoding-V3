"""
读取文件工具
"""

from typing import Any, Dict

from ...executor import tool_executor
from ...types import ToolCategory, ToolContext, ToolDefinition, ToolResult, ToolArchitecture
from src.modules.file_system.reader import FileReader

from src.logger import get_logger

logger = get_logger(__name__)


async def read_file_handler(parameters: Dict[str, Any], context: ToolContext) -> ToolResult:
    """
    读取文件处理函数
    
    Args:
        parameters: 工具参数
            - file_path: 文件路径（必需，支持绝对路径或相对路径）
                - 绝对路径：如 "E:\\project\\src\\main.py" 或 "/home/user/project/src/main.py"
                - 相对路径：相对于 workspace_root，如 "src/main.py" 或 "main.py"
                - 注意：绝对路径必须在工作区内，否则会报错"路径不在工作区内"
            - start_line: 起始行号（可选，从1开始，如果提供则只读取指定行范围）
            - end_line: 结束行号（可选，包含，如果提供则只读取指定行范围）
            - encoding: 文件编码（可选，默认 utf-8）
        context: 执行上下文（包含 workspace_root）
        
    Returns:
        工具执行结果
    """
    file_path = parameters.get("file_path")
    start_line = parameters.get("start_line")
    end_line = parameters.get("end_line")
    encoding = parameters.get("encoding", "utf-8")
    
    if not file_path:
        return ToolResult(success=False, error="缺少必需参数: file_path")
    
    try:
        # 使用 context 中的 workspace_root（如果提供）
        from pathlib import Path
        workspace_root = None
        if context.workspace_root and context.workspace_root.strip():
            workspace_root = Path(context.workspace_root)
            logger.debug(
                "tool.read_file.using_context_workspace",
                message="使用 context 中的 workspace_root",
                workspace_root=str(workspace_root),
                file_path=file_path,
            )
        else:
            logger.debug(
                "tool.read_file.using_config_workspace",
                message="使用配置中的 workspace_root",
                file_path=file_path,
            )
        
        reader = FileReader(workspace_root=workspace_root)
        
        # 如果提供了行号范围，使用 read_file_lines
        if start_line is not None or end_line is not None:
            start = start_line if start_line is not None else 1
            end = end_line if end_line is not None else None
            success, lines_or_error, actual_path = await reader.read_file_lines(
                file_path, start_line=start, end_line=end, encoding=encoding
            )
            
            if not success:
                return ToolResult(success=False, error=lines_or_error)
            
            # 将行列表合并为内容
            content = "".join(lines_or_error) if isinstance(lines_or_error, list) else lines_or_error
            
            return ToolResult(
                success=True,
                data={
                    "file_path": actual_path,
                    "content": content,
                    "start_line": start,
                    "end_line": end,
                    "line_count": len(lines_or_error) if isinstance(lines_or_error, list) else 0,
                    "size": len(content),
                },
            )
        else:
            # 读取整个文件
            success, content, actual_path = await reader.read_file(file_path, encoding)
            
            if not success:
                return ToolResult(success=False, error=content)
            
            return ToolResult(
                success=True,
                data={
                    "file_path": actual_path,
                    "content": content,
                    "size": len(content),
                },
            )
    except Exception as e:
        logger.error("tool.read_file.error", message="读取文件失败", file_path=file_path, error=str(e), exc_info=True)
        return ToolResult(success=False, error=f"读取文件失败: {str(e)}")


# 工具定义
read_file_tool = ToolDefinition(
    name="read_file",
    description="读取文件内容",
    category=ToolCategory.FILE_OPERATION,
    architecture=ToolArchitecture.LOCAL,
    parameters={
        "type": "object",
        "properties": {
            "file_path": {
                "type": "string",
                "description": "文件路径（支持绝对路径或相对路径）。相对路径：相对于workspace_root，例如：'src/service.py' 或 'main.py'。绝对路径：完整路径，例如：'E:\\project\\src\\main.py' 或 '/home/user/project/src/main.py'。注意：绝对路径必须在工作区内，否则会报错'路径不在工作区内'。推荐使用相对路径，但如果工具返回的是绝对路径，也可以直接使用。",
            },
            "start_line": {
                "type": "integer",
                "description": "起始行号（可选，从1开始，如果提供则只读取指定行范围）",
            },
            "end_line": {
                "type": "integer",
                "description": "结束行号（可选，包含，如果提供则只读取指定行范围）",
            },
            "encoding": {
                "type": "string",
                "description": "文件编码（默认 utf-8）",
                "default": "utf-8",
            },
        },
        "required": ["file_path"],
    },
    handler=read_file_handler,
)

