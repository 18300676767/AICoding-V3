"""
长期记忆管理
管理跨会话的用户偏好、项目知识、解决方案库等
"""

from typing import Any, Optional

from backend.src.logger import get_logger
from storage.graph.src.modules.project_storage import ProjectStorage

logger = get_logger(__name__)


class LongTermMemory:
    """长期记忆管理器"""
    
    def __init__(self):
        """初始化长期记忆管理器"""
        self.project_storage = ProjectStorage()
    
    async def get_user_profile(
        self,
        user_id: Optional[str] = None,
        workspace_root: Optional[str] = None,
    ) -> dict[str, Any]:
        """
        获取用户画像（长期记忆）
        
        Args:
            user_id: 用户ID（可选）
            workspace_root: 工作区根目录（可选）
            
        Returns:
            用户画像字典
        """
        # TODO: 从图数据库或向量数据库获取用户画像
        # 目前返回默认值
        return {
            "coding_style": "未设置",
            "communication_style": "实用型",
            "detail_level": "medium",
            "verification_required": False,
        }
    
    async def get_project_knowledge(
        self,
        workspace_root: str,
    ) -> dict[str, Any]:
        """
        获取项目知识（长期记忆）
        
        Args:
            workspace_root: 工作区根目录
            
        Returns:
            项目知识字典
        """
        try:
            project_info = await self.project_storage.get_project_by_workspace(workspace_root)
            if project_info:
                return {
                    "project_type": project_info.get("project_type", "未知"),
                    "tech_stack": project_info.get("tech_stack", []),
                    "dependencies": project_info.get("dependencies", []),
                    "statistics": project_info.get("statistics", {}),
                }
        except Exception as e:
            logger.warning("long_term_memory.project_knowledge.error", error=str(e))
        
        return {
            "project_type": "未知",
            "tech_stack": [],
            "dependencies": [],
            "statistics": {},
        }
    
    async def get_solution_library(
        self,
        workspace_root: Optional[str] = None,
        query: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        """
        获取解决方案库（长期记忆）
        
        Args:
            workspace_root: 工作区根目录（可选）
            query: 查询关键词（可选）
            
        Returns:
            解决方案列表
        """
        # TODO: 从图数据库或向量数据库获取解决方案库
        # 目前返回空列表
        return []
    
    async def get_learned_patterns(
        self,
        workspace_root: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        """
        获取学习到的模式（长期记忆）
        
        Args:
            workspace_root: 工作区根目录（可选）
            
        Returns:
            模式列表
        """
        # TODO: 从图数据库或向量数据库获取学习到的模式
        # 目前返回空列表
        return []
    
    async def get_all(
        self,
        user_id: Optional[str] = None,
        workspace_root: Optional[str] = None,
    ) -> dict[str, Any]:
        """
        获取所有长期记忆
        
        Args:
            user_id: 用户ID（可选）
            workspace_root: 工作区根目录（可选）
            
        Returns:
            长期记忆字典
        """
        return {
            "user_profile": await self.get_user_profile(user_id, workspace_root),
            "project_knowledge": await self.get_project_knowledge(workspace_root) if workspace_root else {},
            "solution_library": await self.get_solution_library(workspace_root),
            "learned_patterns": await self.get_learned_patterns(workspace_root),
        }

