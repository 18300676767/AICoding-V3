"""
错误处理中间件
统一处理异常和错误响应
"""

from fastapi import Request, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from backend.src.logger import get_logger, log_error
from backend.src.modules.message.models import ErrorResponse

logger = get_logger(__name__)


class ErrorHandlerMiddleware(BaseHTTPMiddleware):
    """错误处理中间件"""

    async def dispatch(self, request: Request, call_next):
        """处理请求并捕获异常"""
        try:
            response = await call_next(request)
            return response
        except Exception as e:
            log_error(logger, e, {"path": request.url.path, "method": request.method})

            error_response = ErrorResponse(
                code="InternalError",
                message=str(e),
                trace_id=getattr(request.state, "trace_id", None),
            )

            return JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                content=error_response.model_dump(by_alias=True),
            )


def error_handler(app):
    """注册错误处理中间件"""
    app.add_middleware(ErrorHandlerMiddleware)
    return app

