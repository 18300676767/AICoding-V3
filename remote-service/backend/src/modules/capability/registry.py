"""
能力注册表
管理所有已注册的能力，支持能力注册、查询、版本管理、依赖管理
"""

from typing import Dict, List, Optional, Set
from backend.src.logger import get_logger
from backend.src.modules.capability.models import (
    CapabilityDefinition,
    CapabilityType,
    CapabilityStatus,
    CapabilityMetadata,
    CapabilityImplementation,
    ToolImplementation,
    CapabilityQualityStandards,
)

logger = get_logger(__name__)


class CapabilityRegistry:
    """能力注册表"""
    
    def __init__(self):
        """初始化能力注册表"""
        self._capabilities: Dict[str, CapabilityDefinition] = {}
        self._capability_by_role: Dict[str, List[str]] = {}
        self._capability_by_category: Dict[str, List[str]] = {}
        self._capability_by_type: Dict[CapabilityType, List[str]] = {}
        self._versions: Dict[str, List[str]] = {}  # capability_id -> [version1, version2, ...]
    
    def register(self, capability: CapabilityDefinition) -> bool:
        """
        注册能力
        
        Args:
            capability: 能力定义
            
        Returns:
            是否注册成功
        """
        try:
            # 1. 验证能力定义
            if not capability.validate():
                logger.error(
                    "capability.registry.register.validation_failed",
                    message="能力定义验证失败",
                    capability_id=capability.metadata.capability_id
                )
                return False
            
            capability_id = capability.metadata.capability_id
            
            # 2. 检查依赖是否存在
            if capability.dependencies:
                if not self.check_dependencies(capability_id, capability.dependencies):
                    logger.error(
                        "capability.registry.register.dependencies_missing",
                        message="能力依赖不存在",
                        capability_id=capability_id,
                        dependencies=capability.dependencies
                    )
                    return False
            
            # 3. 检查循环依赖
            if self.detect_circular_dependency(capability_id, capability.dependencies or []):
                logger.error(
                    "capability.registry.register.circular_dependency",
                    message="检测到循环依赖",
                    capability_id=capability_id
                )
                return False
            
            # 4. 注册到注册表
            self._capabilities[capability_id] = capability
            
            # 5. 更新索引
            self._update_indices(capability)
            
            # 6. 版本管理
            if capability_id not in self._versions:
                self._versions[capability_id] = []
            self._versions[capability_id].append(capability.metadata.version)
            
            logger.info(
                "capability.registry.register.success",
                message="能力注册成功",
                capability_id=capability_id,
                version=capability.metadata.version
            )
            
            return True
            
        except Exception as e:
            logger.error(
                "capability.registry.register.error",
                message=f"能力注册失败: {str(e)}",
                capability_id=capability.metadata.capability_id,
                exc_info=True
            )
            return False
    
    def get(self, capability_id: str, version: Optional[str] = None) -> Optional[CapabilityDefinition]:
        """
        根据ID获取能力
        
        Args:
            capability_id: 能力ID
            version: 版本号（可选，如果不提供则返回最新版本）
            
        Returns:
            能力定义，如果不存在则返回None
        """
        if capability_id not in self._capabilities:
            return None
        
        capability = self._capabilities[capability_id]
        
        # 如果指定了版本，检查版本是否匹配
        if version and capability.metadata.version != version:
            # 这里可以扩展为支持多版本存储
            logger.warning(
                "capability.registry.get.version_mismatch",
                message="版本不匹配",
                capability_id=capability_id,
                requested_version=version,
                current_version=capability.metadata.version
            )
            return None
        
        return capability
    
    def get_by_role(self, role: str) -> List[CapabilityDefinition]:
        """
        根据角色获取能力列表
        
        Args:
            role: 角色名称（如'senior_engineer'、'architect'）
            
        Returns:
            能力定义列表
        """
        capability_ids = self._capability_by_role.get(role, [])
        capabilities = []
        
        for capability_id in capability_ids:
            capability = self.get(capability_id)
            if capability:
                capabilities.append(capability)
        
        return capabilities
    
    def get_by_category(self, category: str) -> List[CapabilityDefinition]:
        """
        根据类别获取能力列表
        
        Args:
            category: 类别（如'base'、'composite'、'methodology'）
            
        Returns:
            能力定义列表
        """
        capability_ids = self._capability_by_category.get(category, [])
        capabilities = []
        
        for capability_id in capability_ids:
            capability = self.get(capability_id)
            if capability:
                capabilities.append(capability)
        
        return capabilities
    
    def get_by_type(self, capability_type: CapabilityType) -> List[CapabilityDefinition]:
        """
        根据类型获取能力列表
        
        Args:
            capability_type: 能力类型
            
        Returns:
            能力定义列表
        """
        capability_ids = self._capability_by_type.get(capability_type, [])
        capabilities = []
        
        for capability_id in capability_ids:
            capability = self.get(capability_id)
            if capability:
                capabilities.append(capability)
        
        return capabilities
    
    def list_all(self) -> List[CapabilityDefinition]:
        """
        列出所有能力
        
        Returns:
            所有能力定义列表
        """
        return list(self._capabilities.values())
    
    def check_dependencies(self, capability_id: str, dependencies: List[str]) -> bool:
        """
        检查能力依赖是否满足
        
        Args:
            capability_id: 能力ID
            dependencies: 依赖的能力ID列表
            
        Returns:
            是否所有依赖都存在
        """
        for dep_id in dependencies:
            if dep_id not in self._capabilities:
                return False
        return True
    
    def detect_circular_dependency(self, capability_id: str, dependencies: List[str]) -> bool:
        """
        检测循环依赖
        
        Args:
            capability_id: 能力ID
            dependencies: 依赖的能力ID列表
            
        Returns:
            是否存在循环依赖
        """
        if not dependencies:
            return False
        
        # 使用DFS检测循环依赖
        visited: Set[str] = set()
        rec_stack: Set[str] = set()
        
        def has_cycle(node: str) -> bool:
            """DFS检测循环"""
            visited.add(node)
            rec_stack.add(node)
            
            capability = self._capabilities.get(node)
            if capability and capability.dependencies:
                for dep in capability.dependencies:
                    if dep not in visited:
                        if has_cycle(dep):
                            return True
                    elif dep in rec_stack:
                        return True
            
            rec_stack.remove(node)
            return False
        
        # 检查新能力是否会导致循环
        # 临时添加新能力到注册表进行检测
        temp_capability = CapabilityDefinition(
            metadata=CapabilityMetadata(
                capability_id=capability_id,
                capability_name="temp",
                description="temp"
            ),
            capability_type=CapabilityType.TOOL,
            implementation=CapabilityImplementation(
                capability_type=CapabilityType.TOOL,
                tool=ToolImplementation(tool_name="temp")
            ),
            quality_standards=CapabilityQualityStandards(standards=[]),
            dependencies=dependencies
        )
        
        # 检查依赖链中是否有循环
        for dep_id in dependencies:
            if dep_id == capability_id:
                return True  # 直接自依赖
            if dep_id in self._capabilities:
                if has_cycle(dep_id):
                    return True
        
        return False
    
    def _update_indices(self, capability: CapabilityDefinition):
        """
        更新索引
        
        Args:
            capability: 能力定义
        """
        capability_id = capability.metadata.capability_id
        
        # 更新类型索引
        capability_type = capability.capability_type
        if capability_type not in self._capability_by_type:
            self._capability_by_type[capability_type] = []
        if capability_id not in self._capability_by_type[capability_type]:
            self._capability_by_type[capability_type].append(capability_id)
        
        # 更新类别索引
        if capability.metadata.category:
            category = capability.metadata.category
            if category not in self._capability_by_category:
                self._capability_by_category[category] = []
            if capability_id not in self._capability_by_category[category]:
                self._capability_by_category[category].append(capability_id)
        
        # 更新角色索引
        if capability.role_requirements:
            for role, requirement in capability.role_requirements.items():
                if requirement == "required" or requirement == "optional":
                    if role not in self._capability_by_role:
                        self._capability_by_role[role] = []
                    if capability_id not in self._capability_by_role[role]:
                        self._capability_by_role[role].append(capability_id)
    
    def get_versions(self, capability_id: str) -> List[str]:
        """
        获取能力的所有版本
        
        Args:
            capability_id: 能力ID
            
        Returns:
            版本列表
        """
        return self._versions.get(capability_id, [])
    
    def unregister(self, capability_id: str) -> bool:
        """
        注销能力
        
        Args:
            capability_id: 能力ID
            
        Returns:
            是否注销成功
        """
        if capability_id not in self._capabilities:
            return False
        
        # 从注册表移除
        del self._capabilities[capability_id]
        
        # 从所有索引中移除
        for capability_type, ids in self._capability_by_type.items():
            if capability_id in ids:
                ids.remove(capability_id)
        
        for category, ids in self._capability_by_category.items():
            if capability_id in ids:
                ids.remove(capability_id)
        
        for role, ids in self._capability_by_role.items():
            if capability_id in ids:
                ids.remove(capability_id)
        
        logger.info(
            "capability.registry.unregister.success",
            message="能力注销成功",
            capability_id=capability_id
        )
        
        return True

