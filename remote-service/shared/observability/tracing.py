"""
链路追踪
实现分布式追踪上下文
"""

import uuid
from contextvars import ContextVar
from typing import Optional

from backend.src.logger import get_logger

logger = get_logger(__name__)

# 追踪上下文变量
_trace_context: ContextVar[Optional["TraceContext"]] = ContextVar(
    "trace_context", default=None
)


class TraceContext:
    """追踪上下文"""

    def __init__(self, trace_id: Optional[str] = None, span_id: Optional[str] = None):
        """
        初始化追踪上下文

        Args:
            trace_id: 追踪 ID（全局唯一）
            span_id: 跨度 ID（当前操作）
        """
        self.trace_id = trace_id or str(uuid.uuid4())
        self.span_id = span_id or str(uuid.uuid4())
        self.parent_span_id: Optional[str] = None
        self.tags: dict[str, str] = {}

    def create_child(self, operation: str) -> "TraceContext":
        """
        创建子跨度

        Args:
            operation: 操作名称

        Returns:
            子追踪上下文
        """
        child = TraceContext(trace_id=self.trace_id)
        child.parent_span_id = self.span_id
        child.tags["operation"] = operation
        return child

    def to_dict(self) -> dict:
        """转换为字典"""
        return {
            "trace_id": self.trace_id,
            "span_id": self.span_id,
            "parent_span_id": self.parent_span_id,
            "tags": self.tags,
        }


def get_trace_context() -> Optional[TraceContext]:
    """
    获取当前追踪上下文

    Returns:
        追踪上下文，如果不存在则返回 None
    """
    return _trace_context.get()


def set_trace_context(context: TraceContext) -> None:
    """
    设置追踪上下文

    Args:
        context: 追踪上下文
    """
    _trace_context.set(context)


def create_trace_context(trace_id: Optional[str] = None) -> TraceContext:
    """
    创建新的追踪上下文

    Args:
        trace_id: 追踪 ID（如果为 None 则生成新的）

    Returns:
        追踪上下文
    """
    context = TraceContext(trace_id=trace_id)
    set_trace_context(context)
    return context

