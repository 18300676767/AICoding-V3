"""
缓存管理
使用 Redis 实现缓存功能
"""

import hashlib
import json
from typing import Any, Callable, Optional

from backend.src.logger import get_logger

from .connection import get_connection_manager

logger = get_logger(__name__)


class CacheManager:
    """缓存管理器"""

    def __init__(self, key_prefix: str = "cache:", default_ttl: int = 3600):
        """
        初始化缓存管理器

        Args:
            key_prefix: 键前缀
            default_ttl: 默认过期时间（秒）
        """
        self.key_prefix = key_prefix
        self.default_ttl = default_ttl

    def _generate_key(self, key: str) -> str:
        """
        生成缓存键

        Args:
            key: 原始键

        Returns:
            完整的缓存键
        """
        # 如果键太长，使用哈希
        if len(key) > 200:
            key_hash = hashlib.md5(key.encode()).hexdigest()
            return f"{self.key_prefix}{key_hash}"
        return f"{self.key_prefix}{key}"

    async def get(self, key: str) -> Optional[Any]:
        """
        获取缓存

        Args:
            key: 键

        Returns:
            缓存值，如果不存在则返回 None
        """
        try:
            client = await get_connection_manager().get_client()
            full_key = self._generate_key(key)
            value_str = await client.get(full_key)

            if value_str is None:
                return None

            # 反序列化
            try:
                return json.loads(value_str)
            except json.JSONDecodeError:
                return value_str
        except Exception as e:
            logger.error("cache.get.error", message=str(e), exc_info=True)
            return None

    async def set(
        self, key: str, value: Any, ttl: Optional[int] = None
    ) -> None:
        """
        设置缓存

        Args:
            key: 键
            value: 值
            ttl: 过期时间（秒），如果为 None 则使用默认值
        """
        try:
            client = await get_connection_manager().get_client()
            full_key = self._generate_key(key)

            # 序列化值
            if isinstance(value, (dict, list)):
                value_str = json.dumps(value, ensure_ascii=False)
            else:
                value_str = str(value)

            ttl = ttl or self.default_ttl
            await client.setex(full_key, ttl, value_str)
        except Exception as e:
            logger.error("cache.set.error", message=str(e), exc_info=True)
            raise

    async def delete(self, key: str) -> None:
        """
        删除缓存

        Args:
            key: 键
        """
        try:
            client = await get_connection_manager().get_client()
            full_key = self._generate_key(key)
            await client.delete(full_key)
        except Exception as e:
            logger.error("cache.delete.error", message=str(e), exc_info=True)

    async def get_or_set(
        self,
        key: str,
        factory: Callable[[], Any],
        ttl: Optional[int] = None,
    ) -> Any:
        """
        获取缓存，如果不存在则调用工厂函数生成并缓存

        Args:
            key: 键
            factory: 工厂函数（用于生成值）
            ttl: 过期时间（秒）

        Returns:
            缓存值或新生成的值
        """
        value = await self.get(key)
        if value is not None:
            return value

        # 生成新值
        value = factory()
        await self.set(key, value, ttl)
        return value

    async def clear_pattern(self, pattern: str) -> int:
        """
        清除匹配模式的所有缓存

        Args:
            pattern: 匹配模式（支持 * 通配符）

        Returns:
            清除的键数量
        """
        try:
            client = await get_connection_manager().get_client()
            full_pattern = f"{self.key_prefix}{pattern}"

            # 查找匹配的键
            keys = []
            async for key in client.scan_iter(match=full_pattern):
                keys.append(key)

            if keys:
                await client.delete(*keys)

            return len(keys)
        except Exception as e:
            logger.error("cache.clear_pattern.error", message=str(e), exc_info=True)
            return 0

