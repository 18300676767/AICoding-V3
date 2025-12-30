"""
能力组合器
根据角色和任务动态组合能力
"""

from typing import List, Dict, Any, Literal, Optional
from backend.src.logger import get_logger
from backend.src.modules.capability.models import CapabilityDefinition
from backend.src.modules.capability.registry import CapabilityRegistry

logger = get_logger(__name__)


class CapabilityComposer:
    """能力组合器"""
    
    def __init__(self, registry: CapabilityRegistry):
        """
        初始化能力组合器
        
        Args:
            registry: 能力注册表
        """
        self.registry = registry
    
    def select_capabilities(
        self,
        role: str,
        task_type: str,
        complexity: Literal["simple", "medium", "complex"] = "medium"
    ) -> List[CapabilityDefinition]:
        """
        根据角色和任务类型选择能力
        
        Args:
            role: 角色（senior_engineer, architect等）
            task_type: 任务类型（code_generation, code_analysis, qa等）
            complexity: 任务复杂度
            
        Returns:
            能力定义列表
        """
        logger.info(
            "capability.composer.select.start",
            message="开始选择能力",
            role=role,
            task_type=task_type,
            complexity=complexity
        )
        
        # 1. 获取角色所需的能力列表
        role_capabilities = self.registry.get_by_role(role)
        
        # 如果角色没有特定能力，尝试获取所有能力（fallback）
        if not role_capabilities:
            logger.warning(
                "capability.composer.select.no_role_capabilities",
                message=f"角色 '{role}' 没有特定能力，尝试获取所有能力",
                role=role
            )
            # 获取所有能力作为fallback
            role_capabilities = self.registry.list_all()
        
        # 2. 根据任务类型筛选能力
        # 这里可以根据任务类型进一步筛选
        # 例如：code_generation需要code_writing_capability
        filtered_capabilities = self._filter_by_task_type(role_capabilities, task_type)
        
        # 如果筛选后没有能力，尝试根据任务类型直接查找
        if not filtered_capabilities:
            logger.warning(
                "capability.composer.select.no_filtered_capabilities",
                message=f"任务类型 '{task_type}' 筛选后没有能力，尝试直接查找",
                task_type=task_type
            )
            # 尝试根据任务类型直接查找能力（例如：code_generation -> code_generation_capability）
            task_capability_id = f"{task_type}_capability"
            task_capability = self.registry.get(task_capability_id)
            if task_capability:
                filtered_capabilities = [task_capability]
            else:
                # 如果还是找不到，使用所有能力
                filtered_capabilities = role_capabilities
        
        # 3. 根据复杂度调整能力
        adjusted_capabilities = self._adjust_by_complexity(filtered_capabilities, complexity)
        
        # 4. 解析能力依赖
        ordered_capabilities = self._resolve_dependencies(adjusted_capabilities)
        
        logger.info(
            "capability.composer.select.completed",
            message="能力选择完成",
            role=role,
            task_type=task_type,
            selected_count=len(ordered_capabilities)
        )
        
        return ordered_capabilities
    
    def compose_capabilities(
        self,
        capabilities: List[CapabilityDefinition],
        strategy: Literal["minimal", "full", "smart"] = "smart"
    ) -> List[CapabilityDefinition]:
        """
        组合能力
        
        Args:
            capabilities: 能力列表
            strategy: 组合策略
                - minimal: 最小组合（只包含必需能力）
                - full: 完整组合（包含所有相关能力）
                - smart: 智能组合（根据任务复杂度选择）
                
        Returns:
            组合后的能力列表
        """
        if strategy == "minimal":
            # 只保留required的能力
            return [cap for cap in capabilities 
                   if not cap.role_requirements or 
                   any(req == "required" for req in cap.role_requirements.values())]
        
        elif strategy == "full":
            # 包含所有能力
            return capabilities
        
        elif strategy == "smart":
            # 智能组合：包含required和部分optional
            result = []
            for cap in capabilities:
                if not cap.role_requirements:
                    result.append(cap)
                else:
                    requirements = list(cap.role_requirements.values())
                    if "required" in requirements:
                        result.append(cap)
                    elif "optional" in requirements and len(result) < len(capabilities) * 0.7:
                        # 只包含部分optional能力（不超过70%）
                        result.append(cap)
            return result
        
        else:
            return capabilities
    
    def _filter_by_task_type(
        self,
        capabilities: List[CapabilityDefinition],
        task_type: str
    ) -> List[CapabilityDefinition]:
        """
        根据任务类型筛选能力
        
        Args:
            capabilities: 能力列表
            task_type: 任务类型
            
        Returns:
            筛选后的能力列表
        """
        # 任务类型到能力类别的映射
        task_type_mapping = {
            "code_generation": ["base", "composite"],
            "code_analysis": ["base", "composite"],
            "qa": ["base"],
        }
        
        categories = task_type_mapping.get(task_type, [])
        
        if not categories:
            # 如果没有映射，返回所有能力
            return capabilities
        
        # 根据类别筛选
        filtered = []
        for cap in capabilities:
            if cap.metadata.category in categories:
                filtered.append(cap)
            # 也包含没有类别的能力（基础能力）
            elif not cap.metadata.category:
                filtered.append(cap)
        
        return filtered
    
    def _adjust_by_complexity(
        self,
        capabilities: List[CapabilityDefinition],
        complexity: Literal["simple", "medium", "complex"]
    ) -> List[CapabilityDefinition]:
        """
        根据复杂度调整能力
        
        Args:
            capabilities: 能力列表
            complexity: 任务复杂度
            
        Returns:
            调整后的能力列表
        """
        if complexity == "simple":
            # 简单任务：只保留基础能力
            return [cap for cap in capabilities 
                   if cap.metadata.category == "base" or not cap.metadata.category]
        
        elif complexity == "complex":
            # 复杂任务：包含所有能力
            return capabilities
        
        else:
            # 中等任务：包含基础能力和部分复合能力
            return [cap for cap in capabilities 
                   if cap.metadata.category in ["base", "composite"] or not cap.metadata.category]
    
    def _resolve_dependencies(
        self,
        capabilities: List[CapabilityDefinition]
    ) -> List[CapabilityDefinition]:
        """
        解析能力依赖，按依赖顺序排序
        
        Args:
            capabilities: 能力列表
            
        Returns:
            按依赖顺序排序的能力列表
        """
        # 构建能力ID到能力的映射
        capability_map = {cap.metadata.capability_id: cap for cap in capabilities}
        
        # 构建依赖图
        graph: Dict[str, List[str]] = {}
        in_degree: Dict[str, int] = {}
        
        for capability in capabilities:
            capability_id = capability.metadata.capability_id
            dependencies = capability.dependencies or []
            
            # 只考虑在当前能力列表中的依赖
            valid_dependencies = [dep for dep in dependencies if dep in capability_map]
            graph[capability_id] = valid_dependencies
            in_degree[capability_id] = len(valid_dependencies)
        
        # 拓扑排序
        result = []
        queue = [cap_id for cap_id, degree in in_degree.items() if degree == 0]
        
        while queue:
            current = queue.pop(0)
            if current in capability_map:
                result.append(capability_map[current])
            
            # 更新依赖该能力的其他能力的入度
            for cap_id, deps in graph.items():
                if current in deps:
                    in_degree[cap_id] -= 1
                    if in_degree[cap_id] == 0 and cap_id not in [r.metadata.capability_id for r in result]:
                        queue.append(cap_id)
        
        # 添加没有依赖关系的剩余能力
        remaining = [cap for cap in capabilities 
                    if cap.metadata.capability_id not in [r.metadata.capability_id for r in result]]
        result.extend(remaining)
        
        return result

