"""
提示词管理器
负责加载和管理提示词模板
"""

import yaml
from pathlib import Path
from typing import Any, Optional

from backend.src.config import get_config
from backend.src.logger import get_logger

logger = get_logger(__name__)


class PromptManager:
    """提示词管理器"""

    def __init__(self, prompts_path: Optional[Path] = None):
        """
        初始化提示词管理器

        Args:
            prompts_path: 提示词文件路径
        """
        config = get_config()
        self.prompts_path = prompts_path or config.prompts_path
        self._prompts: dict[str, dict[str, Any]] = {}
        self._load_prompts()

    def _load_prompts(self) -> None:
        """加载提示词文件"""
        try:
            if not self.prompts_path.exists():
                logger.warning("prompt.file.not_found", path=str(self.prompts_path))
                return

            with open(self.prompts_path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f)

            if not isinstance(data, dict) or "prompts" not in data:
                logger.warning("prompt.format.invalid")
                return

            self._prompts = data["prompts"]
            logger.info("prompt.loaded", count=len(self._prompts))
        except Exception as e:
            logger.error("prompt.load.error", message=str(e), exc_info=True)

    def get_prompt(self, prompt_id: str) -> dict[str, Any]:
        """
        获取提示词

        Args:
            prompt_id: 提示词 ID

        Returns:
            提示词字典，包含 role, title, description, content 等字段
        """
        prompt = self._prompts.get(prompt_id)
        if not prompt:
            # 返回默认提示词
            logger.warning("prompt.not_found", prompt_id=prompt_id)
            return self._prompts.get("default", {})
        return prompt

    def get_content(self, prompt_id: str) -> str:
        """
        获取提示词内容

        Args:
            prompt_id: 提示词 ID

        Returns:
            提示词内容字符串
        """
        prompt = self.get_prompt(prompt_id)
        return prompt.get("content", "")

    def list_prompts(self) -> list[str]:
        """
        列出所有提示词 ID

        Returns:
            提示词 ID 列表
        """
        return list(self._prompts.keys())

    def reload(self) -> None:
        """重新加载提示词文件"""
        self._load_prompts()

