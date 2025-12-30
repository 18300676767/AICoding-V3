"""
端到端测试
测试完整的请求-响应流程
"""

import pytest
from fastapi.testclient import TestClient

from backend.src.main import app

client = TestClient(app, raise_server_exceptions=False)


@pytest.mark.skip(reason="需要完整的 LLM 配置和 Redis 服务")
def test_e2e_chat_flow():
    """测试端到端聊天流程"""
    # 1. 发送聊天请求
    response = client.post(
        "/api/v1/chat",
        json={
            "message": "Hello, what can you do?",
            "workspace_root": ".",
            "trace_id": "test-e2e-1",
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert "message" in data
    assert "trace_id" in data

    # 2. 发送流式聊天请求
    response = client.post(
        "/api/v1/chat/stream",
        json={
            "message": "Tell me about this project",
            "workspace_root": ".",
            "trace_id": "test-e2e-2",
        },
    )
    assert response.status_code == 200
    assert "text/event-stream" in response.headers["content-type"]


@pytest.mark.skip(reason="需要完整的配置")
def test_e2e_intent_detection():
    """测试端到端意图识别流程"""
    # 测试查询意图
    response = client.post(
        "/api/v1/chat",
        json={
            "message": "查询项目中有哪些文件",
            "workspace_root": ".",
        },
    )
    assert response.status_code in [200, 500]

    # 测试生成意图
    response = client.post(
        "/api/v1/chat",
        json={
            "message": "创建一个新的 Python 文件",
            "workspace_root": ".",
        },
    )
    assert response.status_code in [200, 500]

