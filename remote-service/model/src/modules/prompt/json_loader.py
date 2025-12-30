"""
JSON提示词工程加载器
从JSON文件加载提示词工程配置
"""

import json
from pathlib import Path
from typing import Any, Optional

from backend.src.config import get_config
from backend.src.logger import get_logger

logger = get_logger(__name__)


class PromptEngineeringLoader:
    """提示词工程JSON加载器"""
    
    def __init__(self, json_path: Optional[Path] = None):
        """
        初始化加载器
        
        Args:
            json_path: JSON文件路径（可选，默认使用prompts/prompt_engineering.json）
        """
        config = get_config()
        if json_path is None:
            prompts_path = config.prompts_path
            if prompts_path:
                json_path = prompts_path.parent / "prompt_engineering.json"
            else:
                # 回退路径
                json_path = Path(__file__).parent.parent.parent.parent.parent / "prompts" / "prompt_engineering.json"
        
        self.json_path = Path(json_path)
        self._data: Optional[dict[str, Any]] = None
        logger.info("prompt.engineering.loader.init", json_path=str(self.json_path))
    
    def load(self) -> dict[str, Any]:
        """
        加载JSON配置
        
        Returns:
            提示词工程配置字典
        """
        if self._data is not None:
            return self._data
        
        if not self.json_path.exists():
            logger.warning("prompt.engineering.json.not_found", json_path=str(self.json_path))
            return {}
        
        try:
            with open(self.json_path, "r", encoding="utf-8") as f:
                self._data = json.load(f)
            
            logger.info(
                "prompt.engineering.json.loaded",
                prompt_name=self._data.get("prompt_name"),
                version=self._data.get("prompt_version")
            )
            return self._data
        except Exception as e:
            logger.error("prompt.engineering.json.load.error", error=str(e), exc_info=True)
            return {}
    
    def reload(self) -> dict[str, Any]:
        """重新加载JSON配置"""
        self._data = None
        return self.load()
    
    def get(self, *keys: str, default: Any = None) -> Any:
        """
        获取配置值（支持嵌套键）
        
        Args:
            *keys: 键路径（如 "role_definition", "ai_role"）
            default: 默认值
            
        Returns:
            配置值
        """
        data = self.load()
        value = data
        for key in keys:
            if isinstance(value, dict):
                value = value.get(key)
                if value is None:
                    return default
            else:
                return default
        return value

