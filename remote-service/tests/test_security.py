"""
安全模块测试
"""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.src.modules.security.auth import AuthenticationMiddleware
from backend.src.modules.security.rate_limit import RateLimitMiddleware
from backend.src.modules.security.input_validation import InputValidationMiddleware


def test_input_validation_sanitize():
    """测试输入清理"""
    sanitized = InputValidationMiddleware.sanitize_string(
        "<script>alert('xss')</script>Hello"
    )
    assert "script" not in sanitized
    assert "Hello" in sanitized


def test_input_validation_middleware():
    """测试输入验证中间件"""
    app = FastAPI()
    app.add_middleware(InputValidationMiddleware)

    @app.post("/test")
    async def test_endpoint():
        return {"status": "ok"}

    client = TestClient(app)
    response = client.post("/test", json={"message": "Hello"})
    assert response.status_code == 200


def test_rate_limit_middleware():
    """测试请求限流中间件"""
    # 注意：这个测试需要 Redis，所以跳过
    pass


def test_auth_middleware():
    """测试身份验证中间件"""
    app = FastAPI()
    app.add_middleware(
        AuthenticationMiddleware, api_keys=["test-key-123"]
    )

    @app.get("/protected")
    async def protected_endpoint():
        return {"status": "ok"}

    client = TestClient(app, raise_server_exceptions=False)

    # 无 API 密钥，应该失败
    response = client.get("/protected")
    assert response.status_code == 401

    # 有 API 密钥，应该成功
    response = client.get(
        "/protected", headers={"X-API-Key": "test-key-123"}
    )
    assert response.status_code == 200

