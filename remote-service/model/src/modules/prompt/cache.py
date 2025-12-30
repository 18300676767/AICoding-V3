"""
提示词缓存
缓存构建后的提示词，提高性能
"""

import hashlib
from typing import Any, Optional

from backend.src.logger import get_logger

logger = get_logger(__name__)


class PromptCache:
    """提示词缓存"""

    def __init__(self, max_size: int = 100):
        """
        初始化提示词缓存

        Args:
            max_size: 最大缓存条目数
        """
        self.max_size = max_size
        self._cache: dict[str, str] = {}

    def _generate_key(
        self,
        prompt_id: str,
        workspace_context: Optional[str] = None,
        intent_constraint: Optional[str] = None,
        **kwargs: Any,
    ) -> str:
        """
        生成缓存键

        Args:
            prompt_id: 提示词 ID
            workspace_context: 工作区上下文
            intent_constraint: 意图约束
            **kwargs: 其他参数

        Returns:
            缓存键（MD5 哈希）
        """
        key_parts = [prompt_id]
        if workspace_context:
            key_parts.append(workspace_context[:100])  # 只使用前100个字符
        if intent_constraint:
            key_parts.append(intent_constraint)
        for k, v in sorted(kwargs.items()):
            if v:
                key_parts.append(f"{k}:{str(v)[:50]}")

        key_str = "|".join(key_parts)
        return hashlib.md5(key_str.encode()).hexdigest()

    def get(
        self,
        prompt_id: str,
        workspace_context: Optional[str] = None,
        intent_constraint: Optional[str] = None,
        **kwargs: Any,
    ) -> Optional[str]:
        """
        获取缓存的提示词

        Args:
            prompt_id: 提示词 ID
            workspace_context: 工作区上下文
            intent_constraint: 意图约束
            **kwargs: 其他参数

        Returns:
            缓存的提示词，如果不存在则返回 None
        """
        key = self._generate_key(prompt_id, workspace_context, intent_constraint, **kwargs)
        return self._cache.get(key)

    def set(
        self,
        prompt: str,
        prompt_id: str,
        workspace_context: Optional[str] = None,
        intent_constraint: Optional[str] = None,
        **kwargs: Any,
    ) -> None:
        """
        设置缓存的提示词

        Args:
            prompt: 提示词内容
            prompt_id: 提示词 ID
            workspace_context: 工作区上下文
            intent_constraint: 意图约束
            **kwargs: 其他参数
        """
        # 如果缓存已满，删除最旧的条目（简单策略：删除第一个）
        if len(self._cache) >= self.max_size:
            first_key = next(iter(self._cache))
            del self._cache[first_key]

        key = self._generate_key(prompt_id, workspace_context, intent_constraint, **kwargs)
        self._cache[key] = prompt

    def clear(self) -> None:
        """清空缓存"""
        self._cache.clear()

    def size(self) -> int:
        """获取缓存大小"""
        return len(self._cache)

