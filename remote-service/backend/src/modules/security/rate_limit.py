"""
请求限流
使用 Redis 实现基于令牌桶的请求限流
"""

import time
from typing import Optional

from fastapi import Request, HTTPException, status
from starlette.middleware.base import BaseHTTPMiddleware

from backend.src.logger import get_logger
from storage.redis.src.modules.cache import CacheManager

logger = get_logger(__name__)


class RateLimitMiddleware(BaseHTTPMiddleware):
    """请求限流中间件"""

    def __init__(
        self,
        app,
        requests_per_minute: int = 60,
        requests_per_hour: int = 1000,
    ):
        """
        初始化请求限流中间件

        Args:
            app: FastAPI 应用
            requests_per_minute: 每分钟请求数限制
            requests_per_hour: 每小时请求数限制
        """
        super().__init__(app)
        self.requests_per_minute = requests_per_minute
        self.requests_per_hour = requests_per_hour
        self.cache = CacheManager(key_prefix="rate_limit:")

    async def dispatch(self, request: Request, call_next):
        """限流检查"""
        # 获取客户端标识（IP 或用户 ID）
        client_id = self._get_client_id(request)

        # 检查每分钟限制
        minute_key = f"{client_id}:minute:{int(time.time() / 60)}"
        minute_count = await self.cache.get(minute_key) or 0
        if minute_count >= self.requests_per_minute:
            logger.warn(
                "rate_limit.exceeded",
                "请求频率超限（每分钟）",
                {"client_id": client_id, "count": minute_count},
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded: too many requests per minute",
            )

        # 检查每小时限制
        hour_key = f"{client_id}:hour:{int(time.time() / 3600)}"
        hour_count = await self.cache.get(hour_key) or 0
        if hour_count >= self.requests_per_hour:
            logger.warn(
                "rate_limit.exceeded",
                "请求频率超限（每小时）",
                {"client_id": client_id, "count": hour_count},
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded: too many requests per hour",
            )

        # 增加计数
        await self.cache.set(minute_key, minute_count + 1, ttl=60)
        await self.cache.set(hour_key, hour_count + 1, ttl=3600)

        return await call_next(request)

    def _get_client_id(self, request: Request) -> str:
        """
        获取客户端标识

        Args:
            request: FastAPI 请求对象

        Returns:
            客户端标识（IP 或用户 ID）
        """
        # 优先使用用户 ID
        user_id = getattr(request.state, "user_id", None)
        if user_id:
            return f"user:{user_id}"

        # 使用 IP 地址
        client_host = request.client.host if request.client else "unknown"
        return f"ip:{client_host}"


def rate_limit(
    requests_per_minute: int = 60, requests_per_hour: int = 1000
) -> RateLimitMiddleware:
    """
    创建请求限流中间件（便捷函数）

    Args:
        requests_per_minute: 每分钟请求数限制
        requests_per_hour: 每小时请求数限制

    Returns:
        请求限流中间件
    """
    return RateLimitMiddleware(
        None, requests_per_minute, requests_per_hour
    )

