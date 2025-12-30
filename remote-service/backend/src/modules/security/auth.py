"""
身份验证
实现 API 密钥、JWT 等身份验证方式
"""

from typing import Optional

from fastapi import Request, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.base import BaseHTTPMiddleware

from backend.src.logger import get_logger

logger = get_logger(__name__)

security = HTTPBearer(auto_error=False)


class AuthenticationMiddleware(BaseHTTPMiddleware):
    """身份验证中间件"""

    def __init__(self, app, api_keys: Optional[list[str]] = None):
        """
        初始化身份验证中间件

        Args:
            app: FastAPI 应用（由 FastAPI 自动传递）
            api_keys: 允许的 API 密钥列表（如果为 None，则禁用验证）
        """
        super().__init__(app)
        self.api_keys = api_keys or []
        self.enabled = len(self.api_keys) > 0

    async def dispatch(self, request: Request, call_next):
        """验证请求身份"""
        # 如果未配置 API 密钥，跳过验证
        if not self.enabled:
            return await call_next(request)

        # 检查 API 密钥
        api_key = request.headers.get("X-API-Key") or request.headers.get(
            "Authorization"
        )

        if api_key:
            # 移除 "Bearer " 前缀（如果存在）
            if api_key.startswith("Bearer "):
                api_key = api_key[7:]

            if api_key in self.api_keys:
                request.state.user_id = "authenticated"
                request.state.api_key = api_key
                return await call_next(request)

        # 验证失败
        logger.warning(
            "auth.failed",
            extra={"path": request.url.path},
        )
        from fastapi.responses import JSONResponse
        return JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": "Invalid API key"},
        )


async def get_current_user(request: Request) -> Optional[str]:
    """
    获取当前用户 ID

    Args:
        request: FastAPI 请求对象

    Returns:
        用户 ID，如果未认证则返回 None
    """
    return getattr(request.state, "user_id", None)

