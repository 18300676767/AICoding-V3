"""
能力加载器
自动发现能力定义文件，按需加载能力定义，加载能力提示词模块，解析能力依赖
"""

import json
import yaml
from pathlib import Path
from typing import List, Dict, Any, Optional
from backend.src.logger import get_logger
from backend.src.modules.capability.models import CapabilityDefinition
from backend.src.modules.capability.registry import CapabilityRegistry

logger = get_logger(__name__)


def _get_project_root() -> Path:
    """
    获取项目根目录（remote-service目录）
    
    Returns:
        项目根目录路径
    """
    # 从当前文件位置向上查找，找到包含 start.py 或 pyproject.toml 的目录
    current = Path(__file__).resolve()
    
    # 向上查找最多5层
    for _ in range(5):
        # 检查是否是项目根目录（包含 start.py 或 pyproject.toml）
        if (current / "start.py").exists() or (current / "pyproject.toml").exists():
            return current
        parent = current.parent
        if parent == current:  # 到达根目录
            break
        current = parent
    
    # 如果找不到，使用当前工作目录
    return Path.cwd()


class CapabilityLoader:
    """能力加载器"""
    
    def __init__(self, registry: CapabilityRegistry, capabilities_dir: Optional[str] = None):
        """
        初始化能力加载器
        
        Args:
            registry: 能力注册表
            capabilities_dir: 能力定义文件目录（如果为None，则自动检测）
        """
        self.registry = registry
        
        # 自动检测项目根目录
        project_root = _get_project_root()
        
        # 确定能力定义目录
        if capabilities_dir:
            self.capabilities_dir = Path(capabilities_dir)
            if not self.capabilities_dir.is_absolute():
                # 相对路径，相对于项目根目录
                self.capabilities_dir = project_root / self.capabilities_dir
        else:
            # 默认路径：项目根目录下的 capabilities 目录
            self.capabilities_dir = project_root / "capabilities"
        
        # 确定提示词目录
        self._prompts_dir = project_root / "prompts" / "capabilities"
        
        logger.debug(
            "capability.loader.init",
            message="能力加载器初始化",
            project_root=str(project_root),
            capabilities_dir=str(self.capabilities_dir),
            prompts_dir=str(self._prompts_dir)
        )
    
    def discover_capabilities(self) -> List[Path]:
        """
        自动发现能力定义文件
        
        Returns:
            能力定义文件路径列表
        """
        capability_files = []
        
        if not self.capabilities_dir.exists():
            logger.warning(
                "capability.loader.discover.directory_not_found",
                message="能力定义目录不存在",
                directory=str(self.capabilities_dir)
            )
            return capability_files
        
        # 扫描目录，查找所有.json和.yaml文件
        for file_path in self.capabilities_dir.rglob("*.json"):
            capability_files.append(file_path)
        
        for file_path in self.capabilities_dir.rglob("*.yaml"):
            capability_files.append(file_path)
        
        for file_path in self.capabilities_dir.rglob("*.yml"):
            capability_files.append(file_path)
        
        logger.info(
            "capability.loader.discover.success",
            message="发现能力定义文件",
            count=len(capability_files)
        )
        
        return capability_files
    
    def load_capability(self, file_path: Path) -> Optional[CapabilityDefinition]:
        """
        加载单个能力定义
        
        Args:
            file_path: 能力定义文件路径
            
        Returns:
            能力定义对象，如果加载失败则返回None
        """
        try:
            # 读取文件
            with open(file_path, 'r', encoding='utf-8') as f:
                if file_path.suffix in ['.yaml', '.yml']:
                    data = yaml.safe_load(f)
                else:
                    data = json.load(f)
            
            # 解析为CapabilityDefinition
            capability = CapabilityDefinition(**data)
            
            # 验证格式
            if not capability.validate():
                logger.error(
                    "capability.loader.load.validation_failed",
                    message="能力定义验证失败",
                    file_path=str(file_path),
                    capability_id=capability.metadata.capability_id
                )
                return None
            
            logger.info(
                "capability.loader.load.success",
                message="能力定义加载成功",
                file_path=str(file_path),
                capability_id=capability.metadata.capability_id
            )
            
            return capability
            
        except Exception as e:
            logger.error(
                "capability.loader.load.error",
                message=f"加载能力定义失败: {str(e)}",
                file_path=str(file_path),
                exc_info=True
            )
            return None
    
    def load_all_capabilities(self) -> List[CapabilityDefinition]:
        """
        加载所有能力定义
        
        Returns:
            能力定义列表
        """
        # 1. 发现所有能力定义文件
        capability_files = self.discover_capabilities()
        
        if not capability_files:
            logger.warning(
                "capability.loader.load_all.no_files",
                message="未发现能力定义文件"
            )
            return []
        
        # 2. 加载每个能力定义
        capabilities = []
        for file_path in capability_files:
            capability = self.load_capability(file_path)
            if capability:
                capabilities.append(capability)
        
        # 3. 解析依赖关系
        capabilities = self.resolve_dependencies(capabilities)
        
        # 4. 注册到注册表
        for capability in capabilities:
            self.registry.register(capability)
        
        logger.info(
            "capability.loader.load_all.success",
            message="所有能力定义加载完成",
            total_count=len(capabilities),
            registered_count=len([c for c in capabilities if c.metadata.capability_id in self.registry._capabilities])
        )
        
        return capabilities
    
    def load_capability_prompt_module(self, capability_id: str) -> Optional[str]:
        """
        加载能力提示词模块
        
        Args:
            capability_id: 能力ID
            
        Returns:
            提示词内容，如果加载失败则返回None
        """
        capability = self.registry.get(capability_id)
        if not capability:
            logger.error(
                "capability.loader.load_prompt.capability_not_found",
                message="能力不存在",
                capability_id=capability_id
            )
            return None
        
        # 检查实现类型
        impl = capability.implementation.get_implementation()
        if not impl:
            logger.warning(
                "capability.loader.load_prompt.no_implementation",
                message="能力没有实现",
                capability_id=capability_id
            )
            return None
        
        # 检查是否有prompt_module属性
        if not hasattr(impl, 'prompt_module'):
            logger.warning(
                "capability.loader.load_prompt.no_prompt_module",
                message="能力没有提示词模块",
                capability_id=capability_id,
                capability_type=capability.capability_type.value
            )
            return None
        
        prompt_module_path = impl.prompt_module
        
        # 构建完整路径
        if prompt_module_path.startswith('/'):
            full_path = Path(prompt_module_path)
        else:
            full_path = self._prompts_dir / prompt_module_path
        
        try:
            with open(full_path, 'r', encoding='utf-8') as f:
                # 尝试作为YAML解析（如果文件是标准YAML格式）
                try:
                    data = yaml.safe_load(f)
                    # 如果解析成功且包含content字段，使用content字段
                    if isinstance(data, dict) and 'content' in data:
                        content = data['content']
                    else:
                        # 如果不是标准YAML格式，直接读取为文本
                        f.seek(0)
                        content = f.read()
                except (yaml.YAMLError, AttributeError):
                    # YAML解析失败，直接读取为文本
                    f.seek(0)
                    content = f.read()
            
            logger.info(
                "capability.loader.load_prompt.success",
                message="能力提示词模块加载成功",
                capability_id=capability_id,
                prompt_module=prompt_module_path
            )
            
            return content
            
        except Exception as e:
            logger.error(
                "capability.loader.load_prompt.error",
                message=f"加载能力提示词模块失败: {str(e)}",
                capability_id=capability_id,
                prompt_module=prompt_module_path,
                exc_info=True
            )
            return None
    
    def resolve_dependencies(self, capabilities: List[CapabilityDefinition]) -> List[CapabilityDefinition]:
        """
        解析能力依赖，按依赖顺序排序
        
        Args:
            capabilities: 能力定义列表
            
        Returns:
            按依赖顺序排序的能力定义列表
        """
        # 构建能力ID到能力的映射
        capability_map = {cap.metadata.capability_id: cap for cap in capabilities}
        
        # 构建依赖图
        graph: Dict[str, List[str]] = {}
        in_degree: Dict[str, int] = {}
        
        for capability in capabilities:
            capability_id = capability.metadata.capability_id
            dependencies = capability.dependencies or []
            
            graph[capability_id] = dependencies
            in_degree[capability_id] = len(dependencies)
        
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
        
        # 检查是否有循环依赖
        if len(result) < len(capabilities):
            remaining = [cap.metadata.capability_id for cap in capabilities 
                        if cap.metadata.capability_id not in [r.metadata.capability_id for r in result]]
            logger.warning(
                "capability.loader.resolve_dependencies.circular_dependency",
                message="检测到循环依赖或缺失依赖",
                remaining_capabilities=remaining
            )
        
        return result

