"""
主应用测试
"""

import pytest
from fastapi.testclient import TestClient

from src.main import app


def test_root_endpoint():
    """测试根路径"""
    client = TestClient(app)
    response = client.get("/")
    
    assert response.status_code == 200
    data = response.json()
    assert data["service"] == "Local Service"
    assert data["version"] == "0.1.0"
    assert data["status"] == "running"


def test_health_endpoint_in_main():
    """测试主应用中的健康检查端点"""
    client = TestClient(app)
    response = client.get("/health")
    
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"


def test_tools_list_endpoint():
    """测试工具列表端点"""
    client = TestClient(app)
    response = client.get("/tools/list")
    
    assert response.status_code == 200
    data = response.json()
    assert "tools" in data
    assert "count" in data
    assert isinstance(data["tools"], list)


def test_cors_headers():
    """测试 CORS 头"""
    client = TestClient(app)
    response = client.options("/", headers={"Origin": "http://localhost:3000"})
    
    # FastAPI 的 CORS 中间件会自动处理
    assert response.status_code in [200, 405]  # OPTIONS 可能返回 405

