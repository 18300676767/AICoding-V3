"""
指标收集
使用 Prometheus 收集应用指标
"""

from typing import Optional

from prometheus_client import Counter, Histogram, Gauge
from prometheus_client import generate_latest, CONTENT_TYPE_LATEST

from backend.src.logger import get_logger

logger = get_logger(__name__)


class MetricsCollector:
    """指标收集器"""

    def __init__(self):
        """初始化指标收集器"""
        # HTTP 请求指标
        self.http_requests_total = Counter(
            "http_requests_total",
            "Total HTTP requests",
            ["method", "endpoint", "status"],
        )

        self.http_request_duration = Histogram(
            "http_request_duration_seconds",
            "HTTP request duration in seconds",
            ["method", "endpoint"],
        )

        # LLM 调用指标
        self.llm_calls_total = Counter(
            "llm_calls_total",
            "Total LLM API calls",
            ["provider", "model", "status"],
        )

        self.llm_call_duration = Histogram(
            "llm_call_duration_seconds",
            "LLM API call duration in seconds",
            ["provider", "model"],
        )

        self.llm_tokens_total = Counter(
            "llm_tokens_total",
            "Total LLM tokens",
            ["provider", "model", "type"],  # type: prompt/completion
        )

        # 意图识别指标
        self.intent_detections_total = Counter(
            "intent_detections_total",
            "Total intent detections",
            ["intent_type", "method"],  # method: llm/rule
        )

        # 任务链指标
        self.task_chains_total = Counter(
            "task_chains_total",
            "Total task chains built",
            ["intent_type", "method"],  # method: llm/rule
        )

        # 活跃会话数
        self.active_sessions = Gauge(
            "active_sessions",
            "Number of active sessions",
        )

    def record_http_request(
        self, method: str, endpoint: str, status: int, duration: float
    ) -> None:
        """
        记录 HTTP 请求指标

        Args:
            method: HTTP 方法
            endpoint: 端点路径
            status: 状态码
            duration: 持续时间（秒）
        """
        self.http_requests_total.labels(
            method=method, endpoint=endpoint, status=status
        ).inc()
        self.http_request_duration.labels(
            method=method, endpoint=endpoint
        ).observe(duration)

    def record_llm_call(
        self,
        provider: str,
        model: str,
        status: str,
        duration: float,
        prompt_tokens: Optional[int] = None,
        completion_tokens: Optional[int] = None,
    ) -> None:
        """
        记录 LLM 调用指标

        Args:
            provider: LLM 提供商
            model: 模型名称
            status: 状态（success/error）
            duration: 持续时间（秒）
            prompt_tokens: Prompt tokens 数
            completion_tokens: Completion tokens 数
        """
        self.llm_calls_total.labels(
            provider=provider, model=model, status=status
        ).inc()
        self.llm_call_duration.labels(
            provider=provider, model=model
        ).observe(duration)

        if prompt_tokens:
            self.llm_tokens_total.labels(
                provider=provider, model=model, type="prompt"
            ).inc(prompt_tokens)

        if completion_tokens:
            self.llm_tokens_total.labels(
                provider=provider, model=model, type="completion"
            ).inc(completion_tokens)

    def record_intent_detection(
        self, intent_type: str, method: str
    ) -> None:
        """
        记录意图识别指标

        Args:
            intent_type: 意图类型
            method: 识别方法（llm/rule）
        """
        self.intent_detections_total.labels(
            intent_type=intent_type, method=method
        ).inc()

    def record_task_chain(
        self, intent_type: str, method: str
    ) -> None:
        """
        记录任务链构建指标

        Args:
            intent_type: 意图类型
            method: 构建方法（llm/rule）
        """
        self.task_chains_total.labels(
            intent_type=intent_type, method=method
        ).inc()

    def set_active_sessions(self, count: int) -> None:
        """
        设置活跃会话数

        Args:
            count: 会话数量
        """
        self.active_sessions.set(count)

    def get_metrics(self) -> bytes:
        """
        获取 Prometheus 指标（用于 /metrics 端点）

        Returns:
            Prometheus 格式的指标数据
        """
        return generate_latest()


# 全局指标收集器实例
_metrics_collector: Optional[MetricsCollector] = None


def get_metrics_collector() -> MetricsCollector:
    """获取指标收集器实例（单例）"""
    global _metrics_collector
    if _metrics_collector is None:
        _metrics_collector = MetricsCollector()
    return _metrics_collector

