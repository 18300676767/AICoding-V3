"""
能力管理器
统一管理能力注册表、加载器、执行器、评估器、组合器
"""

from typing import Optional
from backend.src.logger import get_logger
from backend.src.modules.capability.registry import CapabilityRegistry
from backend.src.modules.capability.loader import CapabilityLoader
from backend.src.modules.capability.executor import CapabilityExecutor
from backend.src.modules.capability.evaluator import CapabilityEvaluator
from backend.src.modules.capability.composer import CapabilityComposer
from backend.src.modules.tool.manager import ToolManager

logger = get_logger(__name__)


class CapabilityManager:
    """能力管理器（单例）"""
    
    _instance: Optional['CapabilityManager'] = None
    _initialized: bool = False
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance
    
    def __init__(self):
        """初始化能力管理器"""
        if self._initialized:
            return
        
        self.registry = CapabilityRegistry()
        self.loader = CapabilityLoader(self.registry)
        self.evaluator = CapabilityEvaluator()
        self.composer = CapabilityComposer(self.registry)
        
        # 执行器需要ToolManager，延迟初始化
        self._executor: Optional[CapabilityExecutor] = None
        
        self._initialized = True
        
        logger.info(
            "capability.manager.initialized",
            message="能力管理器初始化完成"
        )
    
    def initialize_executor(self, tool_manager: ToolManager):
        """
        初始化能力执行器（需要ToolManager）
        
        Args:
            tool_manager: 工具管理器
        """
        if self._executor is None:
            self._executor = CapabilityExecutor(self.registry, tool_manager)
            logger.info(
                "capability.manager.executor.initialized",
                message="能力执行器初始化完成"
            )
    
    @property
    def executor(self) -> CapabilityExecutor:
        """获取能力执行器"""
        if self._executor is None:
            raise RuntimeError("能力执行器未初始化，请先调用initialize_executor")
        return self._executor
    
    def load_all_capabilities(self) -> int:
        """
        加载所有能力定义
        
        Returns:
            加载的能力数量
        """
        capabilities = self.loader.load_all_capabilities()
        logger.info(
            "capability.manager.load_all.completed",
            message="所有能力定义加载完成",
            count=len(capabilities)
        )
        return len(capabilities)
    
    def get_capability(self, capability_id: str):
        """获取能力"""
        return self.registry.get(capability_id)
    
    def list_capabilities(self):
        """列出所有能力"""
        return self.registry.list_all()


def get_capability_manager() -> CapabilityManager:
    """
    获取能力管理器单例
    
    Returns:
        能力管理器实例
    """
    return CapabilityManager()

