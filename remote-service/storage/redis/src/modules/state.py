"""
状态存储
使用 Redis 存储会话状态和临时数据
"""

import json
from typing import Any, Optional

from backend.src.logger import get_logger

from .connection import get_connection_manager

logger = get_logger(__name__)


class StateStore:
    """状态存储"""

    def __init__(self, key_prefix: str = "state:"):
        """
        初始化状态存储

        Args:
            key_prefix: 键前缀
        """
        self.key_prefix = key_prefix

    async def set(
        self, key: str, value: Any, ttl: Optional[int] = None
    ) -> None:
        """
        设置状态

        Args:
            key: 键
            value: 值（可以是任意可序列化的对象）
            ttl: 过期时间（秒）
        """
        try:
            client = await get_connection_manager().get_client()
            full_key = f"{self.key_prefix}{key}"

            # 序列化值
            if isinstance(value, (dict, list)):
                value_str = json.dumps(value, ensure_ascii=False)
            else:
                value_str = str(value)

            if ttl:
                await client.setex(full_key, ttl, value_str)
            else:
                await client.set(full_key, value_str)
        except Exception as e:
            # Redis 不可用时，记录警告但不抛出异常，允许降级处理
            logger.warn(
                "state.set.error",
                message=f"Redis 不可用，状态未保存: {e}",
                key=key,
            )
            # 不抛出异常，允许系统在 Redis 不可用时继续运行

    async def get(self, key: str) -> Optional[Any]:
        """
        获取状态

        Args:
            key: 键

        Returns:
            值，如果不存在则返回 None
        """
        try:
            client = await get_connection_manager().get_client()
            full_key = f"{self.key_prefix}{key}"
            value_str = await client.get(full_key)

            if value_str is None:
                return None

            # 尝试反序列化
            try:
                return json.loads(value_str)
            except json.JSONDecodeError:
                return value_str
        except Exception as e:
            # Redis 是可选的，连接失败时记录警告而不是错误
            logger.warning(
                "state.get.error",
                message=f"Redis 不可用（可选服务），状态未获取: {str(e)}",
                key=key,
            )
            return None

    async def delete(self, key: str) -> None:
        """
        删除状态

        Args:
            key: 键
        """
        try:
            client = await get_connection_manager().get_client()
            full_key = f"{self.key_prefix}{key}"
            await client.delete(full_key)
        except Exception as e:
            # Redis 是可选的，连接失败时记录警告而不是错误
            logger.warning(
                "state.delete.error",
                message=f"Redis 不可用（可选服务），状态未删除: {str(e)}",
                key=key,
            )

    async def exists(self, key: str) -> bool:
        """
        检查键是否存在

        Args:
            key: 键

        Returns:
            是否存在
        """
        try:
            client = await get_connection_manager().get_client()
            full_key = f"{self.key_prefix}{key}"
            return await client.exists(full_key) > 0
        except Exception as e:
            # Redis 是可选的，连接失败时记录警告而不是错误
            logger.warning(
                "state.exists.error",
                message=f"Redis 不可用（可选服务），无法检查键: {str(e)}",
                key=key,
            )
            return False

    async def set_ttl(self, key: str, ttl: int) -> None:
        """
        设置过期时间

        Args:
            key: 键
            ttl: 过期时间（秒）
        """
        try:
            client = await get_connection_manager().get_client()
            full_key = f"{self.key_prefix}{key}"
            await client.expire(full_key, ttl)
        except Exception as e:
            # Redis 是可选的，连接失败时记录警告而不是错误
            logger.warning(
                "state.set_ttl.error",
                message=f"Redis 不可用（可选服务），无法设置过期时间: {str(e)}",
                key=key,
            )

