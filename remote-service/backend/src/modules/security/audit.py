"""
安全审计日志
记录安全相关事件和操作
"""

from datetime import datetime
from typing import Any, Optional

from fastapi import Request

from backend.src.logger import get_logger
from storage.redis.src.modules.state import StateStore

logger = get_logger(__name__)


class AuditLogger:
    """安全审计日志记录器"""

    def __init__(self):
        """初始化审计日志记录器"""
        self.state_store = StateStore(key_prefix="audit:")

    async def log_event(
        self,
        event_type: str,
        user_id: Optional[str] = None,
        ip_address: Optional[str] = None,
        details: Optional[dict[str, Any]] = None,
    ) -> None:
        """
        记录审计事件

        Args:
            event_type: 事件类型（login, logout, api_call, error 等）
            user_id: 用户 ID
            ip_address: IP 地址
            details: 详细信息
        """
        event = {
            "event_type": event_type,
            "user_id": user_id,
            "ip_address": ip_address,
            "timestamp": datetime.now().isoformat(),
            "details": details or {},
        }

        # 记录到日志
        logger.info(
            "audit.event",
            message=f"审计事件: {event_type}",
            event_type=event_type,
            user_id=user_id,
            ip_address=ip_address,
            timestamp=event["timestamp"],
            details=event.get("details", {}),
        )

        # 存储到 Redis（可选，用于查询和分析）
        try:
            event_id = f"{event_type}:{datetime.now().timestamp()}"
            await self.state_store.set(event_id, event, ttl=86400 * 30)  # 保存30天
        except Exception as e:
            logger.error("audit.store.error", message=str(e), exc_info=True)

    async def log_api_call(
        self,
        request: Request,
        response_status: int,
        duration_ms: float,
    ) -> None:
        """
        记录 API 调用

        Args:
            request: FastAPI 请求对象
            response_status: 响应状态码
            duration_ms: 请求持续时间（毫秒）
        """
        user_id = getattr(request.state, "user_id", None)
        ip_address = request.client.host if request.client else None

        await self.log_event(
            event_type="api_call",
            user_id=user_id,
            ip_address=ip_address,
            details={
                "method": request.method,
                "path": request.url.path,
                "status": response_status,
                "duration_ms": duration_ms,
            },
        )

    async def log_auth_failure(
        self, request: Request, reason: str
    ) -> None:
        """
        记录认证失败

        Args:
            request: FastAPI 请求对象
            reason: 失败原因
        """
        ip_address = request.client.host if request.client else None

        await self.log_event(
            event_type="auth_failure",
            ip_address=ip_address,
            details={
                "path": request.url.path,
                "reason": reason,
            },
        )

    async def log_rate_limit_exceeded(
        self, request: Request, limit_type: str
    ) -> None:
        """
        记录限流超限

        Args:
            request: FastAPI 请求对象
            limit_type: 限制类型（minute/hour）
        """
        user_id = getattr(request.state, "user_id", None)
        ip_address = request.client.host if request.client else None

        await self.log_event(
            event_type="rate_limit_exceeded",
            user_id=user_id,
            ip_address=ip_address,
            details={
                "path": request.url.path,
                "limit_type": limit_type,
            },
        )

