"""
SSE 流式响应
实现 Server-Sent Events 流式响应
"""

import json
from typing import AsyncGenerator

from fastapi.responses import StreamingResponse
from starlette.types import Message

from backend.src.logger import get_logger

logger = get_logger(__name__)


class SSEResponse:
    """SSE 响应"""

    @staticmethod
    def create_stream(
        generator: AsyncGenerator[str, None],
    ) -> StreamingResponse:
        """
        创建 SSE 流式响应

        Args:
            generator: 异步生成器，产生要发送的数据

        Returns:
            StreamingResponse 对象
        """
        async def event_generator() -> AsyncGenerator[bytes, None]:
            try:
                async for chunk in generator:
                    # SSE 格式：data: {content}\n\n
                    if chunk:
                        yield f"data: {json.dumps(chunk, ensure_ascii=False)}\n\n".encode("utf-8")
                # 发送结束标记
                yield "data: [DONE]\n\n".encode("utf-8")
            except Exception as e:
                logger.error("sse.stream.error", message=str(e), exc_info=True)
                error_data = {"error": str(e), "done": True}
                yield f"data: {json.dumps(error_data, ensure_ascii=False)}\n\n".encode("utf-8")
                # 发送结束标记
                yield "data: [DONE]\n\n".encode("utf-8")

        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",  # 禁用 Nginx 缓冲
            },
        )

    @staticmethod
    async def send_chunk(chunk: dict) -> str:
        """
        格式化 SSE 数据块

        Args:
            chunk: 数据字典

        Returns:
            格式化的 SSE 字符串
        """
        return f"data: {json.dumps(chunk, ensure_ascii=False)}\n\n"

    @staticmethod
    async def send_done() -> str:
        """
        发送结束标记

        Returns:
            SSE 结束标记
        """
        return "data: [DONE]\n\n"

