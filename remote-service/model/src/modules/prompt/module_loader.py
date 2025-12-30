"""
提示词模块加载器
负责从 YAML 文件加载提示词模块
"""

import yaml
from pathlib import Path
from typing import Optional

from backend.src.config import get_config
from backend.src.logger import get_logger

logger = get_logger(__name__)


class ModuleLoader:
    """模块加载器"""

    def __init__(self, modules_base_path: Optional[Path] = None):
        """
        初始化模块加载器

        Args:
            modules_base_path: 模块基础路径
        """
        config = get_config()
        if modules_base_path is None:
            # 默认路径：prompts/modules/
            prompts_path = config.prompts_path
            if prompts_path:
                modules_base_path = prompts_path.parent / "modules"
            else:
                # 回退路径
                modules_base_path = Path(__file__).parent.parent.parent.parent.parent / "prompts" / "modules"
        
        self.modules_base_path = Path(modules_base_path)
        logger.info("module.loader.init", modules_path=str(self.modules_base_path))

    def load_module(self, module_path: str) -> Optional[str]:
        """
        加载模块内容

        Args:
            module_path: 模块路径，格式如 "base/role" 或 "intent/codegen"

        Returns:
            模块内容字符串，如果模块不存在则返回 None
        """
        # 构建完整文件路径
        file_path = self.modules_base_path / f"{module_path}.yaml"
        
        if not file_path.exists():
            logger.warning("module.not_found", module_path=module_path, file_path=str(file_path))
            return None

        try:
            with open(file_path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f)
            
            if not isinstance(data, dict) or "content" not in data:
                logger.warning("module.format.invalid", module_path=module_path)
                return None
            
            content = data.get("content", "")
            logger.debug("module.loaded", module_path=module_path)
            return content
        except Exception as e:
            logger.error("module.load.error", module_path=module_path, error=str(e), exc_info=True)
            return None

    def load_modules(self, module_paths: list[str]) -> list[str]:
        """
        批量加载模块

        Args:
            module_paths: 模块路径列表

        Returns:
            模块内容列表（过滤掉 None）
        """
        modules = []
        for path in module_paths:
            content = self.load_module(path)
            if content:
                modules.append(content)
        return modules

    def module_exists(self, module_path: str) -> bool:
        """
        检查模块是否存在

        Args:
            module_path: 模块路径

        Returns:
            模块是否存在
        """
        file_path = self.modules_base_path / f"{module_path}.yaml"
        return file_path.exists()

