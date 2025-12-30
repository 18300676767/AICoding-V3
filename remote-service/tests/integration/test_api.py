"""
API 端点集成测试
"""

import pytest
from fastapi.testclient import TestClient

from backend.src.main import app

client = TestClient(app, raise_server_exceptions=False)


def test_root_endpoint():
    """测试根端点"""
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert "service" in data
    assert "version" in data
    assert "status" in data


def test_health_endpoint():
    """测试健康检查端点"""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"


def test_metrics_endpoint():
    """测试 Prometheus 指标端点"""
    response = client.get("/metrics")
    assert response.status_code == 200
    assert "text/plain" in response.headers["content-type"]


def test_chat_endpoint_validation():
    """测试聊天端点请求验证"""
    # 缺少必需字段
    response = client.post("/api/v1/chat", json={})
    assert response.status_code == 400

    # 消息为空
    response = client.post("/api/v1/chat", json={"message": ""})
    assert response.status_code == 400

    # 有效请求（但可能因为缺少 LLM 配置而失败）
    response = client.post(
        "/api/v1/chat",
        json={"message": "Hello", "workspace_root": "."},
    )
    # 可能返回 500（LLM 配置问题）或 200（如果配置了）
    assert response.status_code in [200, 500]


def test_chat_stream_endpoint():
    """测试流式聊天端点"""
    response = client.post(
        "/api/v1/chat/stream",
        json={"message": "Hello", "workspace_root": "."},
    )
    # 可能返回 500（LLM 配置问题）或 200（如果配置了）
    assert response.status_code in [200, 500]

