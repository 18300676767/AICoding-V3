"""
性能测试
测试 API 响应时间和吞吐量
"""

import time

import pytest
from fastapi.testclient import TestClient

from backend.src.main import app

client = TestClient(app, raise_server_exceptions=False)


def test_response_time():
    """测试响应时间"""
    start_time = time.time()
    response = client.get("/health")
    duration = time.time() - start_time

    assert response.status_code == 200
    # 健康检查应该在 100ms 内完成
    assert duration < 0.1


def test_concurrent_requests():
    """测试并发请求"""
    import concurrent.futures

    def make_request():
        return client.get("/health")

    start_time = time.time()
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as executor:
        futures = [executor.submit(make_request) for _ in range(10)]
        results = [f.result() for f in concurrent.futures.as_completed(futures)]
    duration = time.time() - start_time

    # 所有请求应该成功
    assert all(r.status_code == 200 for r in results)
    # 10 个并发请求应该在 1 秒内完成
    assert duration < 1.0


@pytest.mark.skip(reason="需要完整的配置")
def test_chat_latency():
    """测试聊天请求延迟"""
    start_time = time.time()
    response = client.post(
        "/api/v1/chat",
        json={"message": "Hello", "workspace_root": "."},
    )
    duration = time.time() - start_time

    # 聊天请求应该在合理时间内完成（即使失败）
    assert duration < 30.0  # 30 秒超时

