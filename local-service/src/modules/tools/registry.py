"""
工具注册表
负责工具的注册、查找和管理
"""

from typing import Dict, Optional

from .types import ToolDefinition

from ...logger import get_logger

logger = get_logger(__name__)


class ToolRegistry:
    """工具注册表（单例）"""
    
    _instance: Optional["ToolRegistry"] = None
    _tools: Dict[str, ToolDefinition] = {}
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance
    
    def register(self, tool: ToolDefinition) -> None:
        """
        注册工具
        
        Args:
            tool: 工具定义
        """
        if tool.name in self._tools:
            logger.warning("tool.registry.duplicate", message="工具已存在，将被覆盖", tool_name=tool.name)
        
        self._tools[tool.name] = tool
        logger.info("tool.registry.registered", message="工具已注册", tool_name=tool.name, category=tool.category)
    
    def get(self, name: str) -> Optional[ToolDefinition]:
        """
        获取工具
        
        Args:
            name: 工具名称
            
        Returns:
            工具定义，如果不存在则返回 None
        """
        return self._tools.get(name)
    
    def list_all(self) -> Dict[str, ToolDefinition]:
        """
        获取所有工具
        
        Returns:
            所有工具的字典
        """
        return self._tools.copy()
    
    def list_by_category(self, category: str) -> Dict[str, ToolDefinition]:
        """
        按类别获取工具
        
        Args:
            category: 工具类别
            
        Returns:
            该类别下的所有工具
        """
        return {
            name: tool
            for name, tool in self._tools.items()
            if tool.category == category
        }
    
    def unregister(self, name: str) -> bool:
        """
        注销工具
        
        Args:
            name: 工具名称
            
        Returns:
            是否成功注销
        """
        if name in self._tools:
            del self._tools[name]
            logger.info("tool.registry.unregistered", message="工具已注销", tool_name=name)
            return True
        return False


# 全局工具注册表实例
tool_registry = ToolRegistry()

