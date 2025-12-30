"""
查询项目概述工具
查询项目整体概述、技术架构、技术选型
"""

from typing import Any

from backend.src.logger import get_logger
from backend.src.modules.project.summarizer import ProjectSummarizer
from storage.graph.src.modules.project_storage import ProjectStorage

logger = get_logger(__name__)


async def query_project_summary(workspace_root: str) -> dict[str, Any]:
    """
    查询项目概述
    
    Args:
        workspace_root: 工作区根目录
        
    Returns:
        项目概述信息
    """
    try:
        # 通过 workspace_root 查找项目
        project_storage = ProjectStorage()
        
        # 尝试通过 workspace_root 查找项目ID
        # 注意：这里需要实现 get_project_by_workspace 方法
        # 暂时使用项目存储的查询方法
        
        # 获取项目信息
        # project_info = await project_storage.get_project_by_workspace(workspace_root)
        
        # 如果找不到项目，返回基本信息
        # 暂时返回一个基本结构
        summarizer = ProjectSummarizer()
        
        # 尝试生成项目概述
        # 注意：这需要项目ID，暂时返回空结构
        result = {
            "workspace_root": workspace_root,
            "overview": None,
            "architecture": None,
            "tech_selection": None,
            "note": "项目概述功能需要项目ID，当前仅返回基本信息",
        }
        
        return result
        
    except Exception as e:
        logger.error(
            "tool.query_project_summary.error",
            message=f"查询项目概述失败: {str(e)}",
            workspace_root=workspace_root,
            exc_info=True,
        )
        return {
            "error": str(e),
            "workspace_root": workspace_root,
        }


# 工具定义（用于注册）
TOOL_DEFINITION = {
    "name": "query_project_summary",
    "description": """
    查询项目整体概述、技术架构、技术选型等信息。
    
    **使用场景**：
    - ✅ **项目概览**：了解项目的整体介绍、架构设计、技术选型
    - ✅ **技术栈识别**：确定项目使用的框架、库、工具
    - ✅ **代码编写前准备**：在编写代码前，先了解项目的技术栈和架构
    - ✅ **代码分析前准备**：在分析代码前，先了解项目的整体架构
    
    **何时使用**：
    1. 用户询问"项目使用了哪些技术"、"技术栈是什么"
    2. 代码编写前需要了解技术栈时
    3. 代码分析前需要了解项目架构时
    4. 需要确定使用哪个框架或库时
    
    **何时不使用**：
    - ❌ 需要查看具体代码结构时 → 使用query_ast_structure
    - ❌ 需要查看文件列表时 → 使用list_files
    - ❌ 需要查看具体代码内容时 → 使用read_file
    
    **注意**：如果返回overview为None，说明项目概述未生成，需要调用其他工具获取信息。
    """,
    "parameters": {
        "type": "object",
        "properties": {
            "workspace_root": {
                "type": "string",
                "description": "工作区根目录路径（必需）",
            },
        },
        "required": ["workspace_root"],
    },
    "handler": query_project_summary,
}

