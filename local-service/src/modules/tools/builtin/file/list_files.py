"""
列出文件工具
"""

import os
from pathlib import Path
from typing import Any, Dict

from ...types import ToolCategory, ToolContext, ToolDefinition, ToolResult, ToolArchitecture

from src.config import get_config
from src.logger import get_logger

logger = get_logger(__name__)
config = get_config()


async def list_files_handler(parameters: Dict[str, Any], context: ToolContext) -> ToolResult:
    """
    列出文件处理函数
    
    Args:
        parameters: 工具参数
            - directory: 目录路径（可选，默认工作区根目录）
            - recursive: 是否递归（可选，默认 false）
            - pattern: 文件模式（可选，如 "*.py"）
        context: 执行上下文
        
    Returns:
        工具执行结果
    """
    # 优先使用context中的workspace_root，如果没有则使用config
    workspace_root = context.workspace_root if context.workspace_root else str(config.get_workspace_root())
    workspace_root_path = Path(workspace_root).resolve()
    
    directory = parameters.get("directory", "")
    recursive = parameters.get("recursive", False)
    pattern = parameters.get("pattern")
    
    try:
        # 如果directory为空，使用workspace_root
        if not directory:
            dir_path = workspace_root_path
        else:
            dir_path = Path(directory)
            if not dir_path.is_absolute():
                dir_path = workspace_root_path / dir_path
        dir_path = dir_path.resolve()
        
        # 验证路径
        resolved_dir = dir_path.resolve()
        resolved_workspace = workspace_root_path.resolve()
        try:
            # Python 3.9+ 使用 is_relative_to
            if not resolved_dir.is_relative_to(resolved_workspace):
                return ToolResult(success=False, error="路径不在工作区内")
        except AttributeError:
            # Python < 3.9 使用其他方法
            try:
                resolved_dir.relative_to(resolved_workspace)
            except ValueError:
                return ToolResult(success=False, error="路径不在工作区内")
        
        if not dir_path.exists() or not dir_path.is_dir():
            return ToolResult(success=False, error=f"目录不存在: {directory}")
        
        # 收集文件
        files = []
        if recursive:
            if pattern:
                files = list(dir_path.rglob(pattern))
            else:
                files = [f for f in dir_path.rglob("*") if f.is_file()]
        else:
            if pattern:
                files = list(dir_path.glob(pattern))
            else:
                # 只列出当前目录的直接文件（不包括子目录）
                files = [f for f in dir_path.iterdir() if f.is_file()]
        
        # 调试日志：记录收集到的文件
        logger.debug(
            "tool.list_files.files_collected",
            message="文件收集完成",
            directory=str(dir_path),
            recursive=recursive,
            pattern=pattern,
            files_count=len(files),
            files_preview=[str(f) for f in files[:10]]  # 只记录前10个文件
        )
        
        # 转换为相对路径
        file_list = [
            {
                "path": str(f.relative_to(workspace_root_path)),
                "name": f.name,
                "size": f.stat().st_size if f.exists() else 0,
                "is_file": f.is_file(),
                "is_dir": f.is_dir(),
            }
            for f in files
        ]
        
        logger.info(
            "tool.list_files.success", 
            message="列出文件成功", 
            directory=str(dir_path), 
            workspace_root=str(workspace_root_path),
            file_count=len(file_list),
            recursive=recursive
        )
        return ToolResult(
            success=True,
            data={
                "directory": str(dir_path),  # 返回绝对路径，更清晰
                "directory_relative": str(dir_path.relative_to(workspace_root_path)),  # 同时返回相对路径
                "workspace_root": str(workspace_root_path),  # 返回工作区根目录
                "files": file_list,
                "count": len(file_list),
                "recursive": recursive,  # 返回是否递归
            },
        )
    except Exception as e:
        logger.error("tool.list_files.error", message="列出文件失败", directory=directory, error=str(e), exc_info=True)
        return ToolResult(success=False, error=f"列出文件失败: {str(e)}")


# 工具定义
list_files_tool = ToolDefinition(
    name="list_files",
    description="列出目录中的文件",
    category=ToolCategory.FILE_OPERATION,
    architecture=ToolArchitecture.LOCAL,
    parameters={
        "type": "object",
        "properties": {
            "directory": {
                "type": "string",
                "description": "目录路径（可选，默认工作区根目录）",
            },
            "recursive": {
                "type": "boolean",
                "description": "是否递归（默认 false）",
                "default": False,
            },
            "pattern": {
                "type": "string",
                "description": "文件模式（可选，如 \"*.py\"）",
            },
        },
        "required": [],
    },
    handler=list_files_handler,
)

