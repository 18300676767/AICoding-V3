"""
Redis 连接管理
管理 Redis 连接池和连接配置
"""

from typing import Optional

import redis.asyncio as redis

from backend.src.config import get_config
from backend.src.logger import get_logger

logger = get_logger(__name__)


class RedisConnectionManager:
    """Redis 连接管理器"""

    def __init__(self):
        """初始化连接管理器"""
        self._redis: Optional[redis.Redis] = None
        self._config = get_config().redis

    async def connect(self) -> redis.Redis:
        """
        建立 Redis 连接

        Returns:
            Redis 客户端实例
        """
        if self._redis is None:
            try:
                self._redis = redis.from_url(
                    f"redis://{self._config.host}:{self._config.port}/{self._config.db}",
                    password=self._config.password,
                    decode_responses=self._config.decode_responses,
                    max_connections=self._config.max_connections,
                )
                logger.info(
                    "redis.connected",
                    message=f"Redis 连接成功: {self._config.host}:{self._config.port}",
                    host=self._config.host,
                    port=self._config.port,
                )
            except Exception as e:
                logger.error("redis.connection.error", message=str(e), exc_info=True)
                raise

        return self._redis

    async def disconnect(self) -> None:
        """断开 Redis 连接"""
        if self._redis:
            await self._redis.aclose()
            self._redis = None
            logger.info("redis.disconnected", message="Redis 连接已断开")

    async def get_client(self) -> redis.Redis:
        """
        获取 Redis 客户端

        Returns:
            Redis 客户端实例
        """
        if self._redis is None:
            try:
                await self.connect()
            except Exception as e:
                # Redis 是可选的，连接失败时记录警告并重新抛出异常
                # 让调用方决定如何处理（通常返回 None 或使用降级方案）
                logger.warning(
                    "redis.get_client.connection_failed",
                    message=f"Redis 连接失败（可选服务）: {str(e)}",
                    host=self._config.host,
                    port=self._config.port,
                )
                raise
        return self._redis

    async def ping(self) -> bool:
        """
        检查 Redis 连接是否正常

        Returns:
            是否连接正常
        """
        try:
            client = await self.get_client()
            await client.ping()
            return True
        except Exception as e:
            # Redis 是可选的，ping 失败时记录警告而不是错误
            logger.warning(
                "redis.ping.error",
                message=f"Redis ping 失败（可选服务）: {str(e)}",
            )
            return False


# 全局连接管理器实例
_connection_manager: Optional[RedisConnectionManager] = None


def get_connection_manager() -> RedisConnectionManager:
    """获取连接管理器实例（单例）"""
    global _connection_manager
    if _connection_manager is None:
        _connection_manager = RedisConnectionManager()
    return _connection_manager

