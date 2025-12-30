"""
性能监控和错误追踪
监控应用性能和追踪错误
"""

import time
from typing import Any, Optional

from backend.src.logger import get_logger
from storage.redis.src.modules.state import StateStore

logger = get_logger(__name__)


class PerformanceMonitor:
    """性能监控器"""

    def __init__(self):
        """初始化性能监控器"""
        self.state_store = StateStore(key_prefix="performance:")

    async def record_operation(
        self,
        operation: str,
        duration_ms: float,
        success: bool = True,
        metadata: Optional[dict[str, Any]] = None,
    ) -> None:
        """
        记录操作性能

        Args:
            operation: 操作名称
            duration_ms: 持续时间（毫秒）
            success: 是否成功
            metadata: 元数据
        """
        record = {
            "operation": operation,
            "duration_ms": duration_ms,
            "success": success,
            "timestamp": time.time(),
            "metadata": metadata or {},
        }

        logger.info(
            "performance.recorded",
            f"性能记录: {operation} ({duration_ms:.2f}ms)",
            record,
        )

        # 存储到 Redis（可选，用于分析）
        try:
            key = f"{operation}:{int(time.time())}"
            await self.state_store.set(key, record, ttl=86400)  # 保存1天
        except Exception as e:
            logger.error("performance.store.error", message=str(e), exc_info=True)

    async def get_operation_stats(
        self, operation: str, time_window: int = 3600
    ) -> dict[str, Any]:
        """
        获取操作统计信息

        Args:
            operation: 操作名称
            time_window: 时间窗口（秒）

        Returns:
            统计信息（平均耗时、成功率等）
        """
        # 这里简化实现，实际应该从 Redis 查询
        return {
            "operation": operation,
            "avg_duration_ms": 0.0,
            "success_rate": 1.0,
            "total_count": 0,
        }


class ErrorTracker:
    """错误追踪器"""

    def __init__(self):
        """初始化错误追踪器"""
        self.state_store = StateStore(key_prefix="errors:")

    async def track_error(
        self,
        error_type: str,
        error_message: str,
        trace_id: Optional[str] = None,
        context: Optional[dict[str, Any]] = None,
    ) -> None:
        """
        追踪错误

        Args:
            error_type: 错误类型
            error_message: 错误消息
            trace_id: 追踪 ID
            context: 上下文信息
        """
        error_record = {
            "error_type": error_type,
            "error_message": error_message,
            "trace_id": trace_id,
            "timestamp": time.time(),
            "context": context or {},
        }

        logger.error(
            "error.tracked",
            f"错误追踪: {error_type}",
            error_record,
        )

        # 存储到 Redis
        try:
            error_id = f"{error_type}:{int(time.time())}"
            await self.state_store.set(error_id, error_record, ttl=86400 * 7)  # 保存7天
        except Exception as e:
            logger.error("error.store.error", message=str(e), exc_info=True)

    async def get_error_summary(
        self, time_window: int = 3600
    ) -> dict[str, Any]:
        """
        获取错误摘要

        Args:
            time_window: 时间窗口（秒）

        Returns:
            错误摘要（错误类型、数量等）
        """
        # 这里简化实现，实际应该从 Redis 查询
        return {
            "total_errors": 0,
            "error_types": {},
            "time_window": time_window,
        }

