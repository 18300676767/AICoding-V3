"""
请求验证中间件
验证请求格式和内容
"""

from fastapi import Request, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from backend.src.logger import get_logger
from backend.src.modules.message.models import ErrorResponse
from backend.src.modules.message.validator import validate_chat_request

logger = get_logger(__name__)


class ValidationMiddleware(BaseHTTPMiddleware):
    """请求验证中间件"""

    async def dispatch(self, request: Request, call_next):
        """验证请求"""
        # 只验证 /chat 和 /chat/stream 端点
        if request.url.path in ["/chat", "/chat/stream"]:
            if request.method == "POST":
                try:
                    body = await request.json()
                    chat_request, error = validate_chat_request(body)
                    if error:
                        return JSONResponse(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            content=error.model_dump(by_alias=True),
                        )
                    # 将验证后的请求存储到 state 中
                    request.state.validated_request = chat_request
                except Exception as e:
                    logger.error("validation.error", message=str(e), exc_info=True)
                    return JSONResponse(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        content=ErrorResponse(
                            code="ValidationError",
                            message=f"请求解析失败: {str(e)}",
                        ).model_dump(by_alias=True),
                    )

        response = await call_next(request)
        return response


def validate_request(app):
    """注册请求验证中间件"""
    app.add_middleware(ValidationMiddleware)
    return app

