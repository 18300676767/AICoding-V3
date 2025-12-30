"""
输入验证
验证和清理用户输入，防止注入攻击
"""

import re
from typing import Any

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware

from backend.src.logger import get_logger

logger = get_logger(__name__)


class InputValidationMiddleware(BaseHTTPMiddleware):
    """输入验证中间件"""

    # 危险字符模式
    DANGEROUS_PATTERNS = [
        r"<script[^>]*>.*?</script>",  # XSS
        r"javascript:",  # JavaScript 协议
        r"on\w+\s*=",  # 事件处理器
        r"eval\s*\(",  # eval 函数
        r"exec\s*\(",  # exec 函数
    ]

    def __init__(self, app, max_length: int = 100000):
        """
        初始化输入验证中间件

        Args:
            app: FastAPI 应用（由 FastAPI 自动传递）
            max_length: 最大输入长度
        """
        super().__init__(app)
        self.max_length = max_length
        self.patterns = [re.compile(pattern, re.IGNORECASE) for pattern in self.DANGEROUS_PATTERNS]

    async def dispatch(self, request: Request, call_next):
        """验证输入"""
        # 只验证 POST 请求的 body
        if request.method == "POST":
            try:
                body = await request.body()
                body_str = body.decode("utf-8", errors="ignore")

                # 检查长度
                if len(body_str) > self.max_length:
                    logger.warn(
                        "input.validation.failed",
                        message="输入内容过长",
                        length=len(body_str),
                        max=self.max_length,
                    )
                    # 不阻止，只记录警告

                # 检查危险模式
                for pattern in self.patterns:
                    if pattern.search(body_str):
                        logger.warn(
                            "input.validation.failed",
                            message="检测到潜在危险输入",
                            pattern=pattern.pattern,
                            path=request.url.path,
                        )
                        # 不阻止，只记录警告（实际应用中可能需要阻止）

            except Exception as e:
                logger.error("input.validation.error", message=str(e), exc_info=True)

        return await call_next(request)

    @staticmethod
    def sanitize_string(value: str) -> str:
        """
        清理字符串（移除危险字符）

        Args:
            value: 原始字符串

        Returns:
            清理后的字符串
        """
        # 移除 HTML 标签
        value = re.sub(r"<[^>]+>", "", value)
        # 移除 JavaScript 协议
        value = re.sub(r"javascript:", "", value, flags=re.IGNORECASE)
        return value.strip()

