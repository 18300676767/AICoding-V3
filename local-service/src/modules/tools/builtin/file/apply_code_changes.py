"""
应用代码变更工具
"""

from typing import Any, Dict

from ...types import ToolCategory, ToolContext, ToolDefinition, ToolResult, ToolArchitecture
from src.modules.file_system.diff_applier import DiffApplier

from src.logger import get_logger

logger = get_logger(__name__)


async def apply_code_changes_handler(parameters: Dict[str, Any], context: ToolContext) -> ToolResult:
    """
    应用代码变更处理函数
    
    Args:
        parameters: 工具参数
            - file_path: 文件路径（必需）
            - new_content: 新内容（可选，与 diff_content 二选一）
            - diff_content: Diff 内容（可选，Unified Diff 格式）
            - create_backup: 是否创建备份（可选，默认 true）
        context: 执行上下文
        
    Returns:
        工具执行结果
    """
    file_path = parameters.get("file_path")
    new_content = parameters.get("new_content")
    diff_content = parameters.get("diff_content")
    create_backup = parameters.get("create_backup", True)
    
    if not file_path:
        return ToolResult(success=False, error="缺少必需参数: file_path")
    
    if not new_content and not diff_content:
        return ToolResult(success=False, error="必须提供 new_content 或 diff_content 之一")
    
    try:
        applier = DiffApplier()
        
        if diff_content:
            # 应用 Diff
            success, error, result = await applier.apply_unified_diff(
                file_path=file_path,
                diff_content=diff_content,
                create_backup=create_backup,
            )
        else:
            # 应用文本变更
            success, error, result = await applier.apply_text_changes(
                file_path=file_path,
                new_content=new_content,
                create_backup=create_backup,
            )
        
        if not success:
            return ToolResult(success=False, error=error)
        
        return ToolResult(
            success=True,
            data=result,
        )
    except Exception as e:
        logger.error("tool.apply_code_changes.error", message="应用代码变更失败", file_path=file_path, error=str(e), exc_info=True)
        return ToolResult(success=False, error=f"应用代码变更失败: {str(e)}")


# 工具定义
apply_code_changes_tool = ToolDefinition(
    name="apply_code_changes",
    description="应用代码变更（支持 Diff 或直接文本替换）",
    category=ToolCategory.FILE_OPERATION,
    architecture=ToolArchitecture.LOCAL,
    parameters={
        "type": "object",
        "properties": {
            "file_path": {
                "type": "string",
                "description": "文件路径",
            },
            "new_content": {
                "type": "string",
                "description": "新内容（与 diff_content 二选一）",
            },
            "diff_content": {
                "type": "string",
                "description": "Diff 内容（Unified Diff 格式，与 new_content 二选一）",
            },
            "create_backup": {
                "type": "boolean",
                "description": "是否创建备份（默认 true）",
                "default": True,
            },
        },
        "required": ["file_path"],
    },
    handler=apply_code_changes_handler,
)

