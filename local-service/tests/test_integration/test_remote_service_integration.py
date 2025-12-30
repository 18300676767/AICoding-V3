"""
Remote Service 集成测试
测试 Local Service 与 Remote Service 的互动
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
import httpx

from src.modules.communication.http.client import RemoteServiceClient, get_remote_client
from src.modules.tools.executor import ToolExecutor
from src.modules.tools.types import ToolContext, ToolArchitecture, ToolCategory


@pytest.mark.asyncio
async def test_remote_service_tool_call_integration():
    """测试调用 Remote Service 工具的完整流程"""
    client = RemoteServiceClient(base_url="http://test-remote.example.com")
    
    mock_response = MagicMock()
    mock_response.json = MagicMock(return_value={
        "success": True,
        "data": {
            "result": "remote_tool_result",
            "metadata": {"source": "remote_service"}
        }
    })
    mock_response.raise_for_status = MagicMock()
    
    with patch.object(client.client, "post", new_callable=AsyncMock) as mock_post:
        mock_post.return_value = mock_response
        
        # 调用 Remote Service 工具
        result = await client.call_tool(
            tool_name="remote_analysis_tool",
            parameters={"query": "analyze code"},
            context={"workspace_root": "/test/workspace"}
        )
        
        assert result["success"] is True
        assert result["data"]["result"] == "remote_tool_result"
        
        # 验证请求格式
        call_args = mock_post.call_args
        assert call_args[0][0] == "http://test-remote.example.com/tools/execute"
        assert call_args[1]["json"]["tool_name"] == "remote_analysis_tool"
        assert call_args[1]["json"]["parameters"]["query"] == "analyze code"


@pytest.mark.asyncio
async def test_remote_service_health_check_integration():
    """测试 Remote Service 健康检查集成"""
    client = RemoteServiceClient(base_url="http://test-remote.example.com")
    
    mock_response = MagicMock()
    mock_response.json = MagicMock(return_value={
        "status": "healthy",
        "service": "remote-service",
        "version": "0.1.0"
    })
    mock_response.raise_for_status = MagicMock()
    
    with patch.object(client.client, "get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_response
        
        result = await client.health_check()
        
        assert result["status"] == "healthy"
        assert result["service"] == "remote-service"


@pytest.mark.asyncio
async def test_remote_service_error_handling():
    """测试 Remote Service 错误处理"""
    client = RemoteServiceClient(base_url="http://test-remote.example.com")
    
    # 测试 HTTP 错误
    with patch.object(client.client, "post", new_callable=AsyncMock) as mock_post:
        mock_post.side_effect = httpx.HTTPStatusError(
            "Service Unavailable",
            request=MagicMock(),
            response=MagicMock(status_code=503)
        )
        
        with pytest.raises(httpx.HTTPStatusError):
            await client.call_tool("test_tool", {"param": "value"})


@pytest.mark.asyncio
async def test_remote_service_timeout():
    """测试 Remote Service 超时处理"""
    client = RemoteServiceClient(base_url="http://test-remote.example.com")
    
    with patch.object(client.client, "post", new_callable=AsyncMock) as mock_post:
        mock_post.side_effect = httpx.TimeoutException("Request timeout")
        
        with pytest.raises(httpx.TimeoutException):
            await client.call_tool("test_tool", {"param": "value"})


@pytest.mark.asyncio
async def test_remote_service_connection_error():
    """测试 Remote Service 连接错误"""
    client = RemoteServiceClient(base_url="http://unreachable.example.com")
    
    with patch.object(client.client, "post", new_callable=AsyncMock) as mock_post:
        mock_post.side_effect = httpx.ConnectError("Connection failed")
        
        with pytest.raises(httpx.ConnectError):
            await client.call_tool("test_tool", {"param": "value"})


def test_remote_client_singleton():
    """测试 Remote Service 客户端单例"""
    client1 = get_remote_client()
    client2 = get_remote_client()
    
    assert client1 is client2


@pytest.mark.asyncio
async def test_remote_service_with_context():
    """测试带上下文的 Remote Service 调用"""
    client = RemoteServiceClient(base_url="http://test-remote.example.com")
    
    mock_response = AsyncMock()
    mock_response.json.return_value = {"success": True, "data": {}}
    mock_response.raise_for_status = MagicMock()
    
    context = {
        "workspace_root": "/test/workspace",
        "user_id": "user123",
        "session_id": "session456"
    }
    
    with patch.object(client.client, "post", new_callable=AsyncMock) as mock_post:
        mock_post.return_value = mock_response
        
        await client.call_tool(
            tool_name="test_tool",
            parameters={"param": "value"},
            context=context
        )
        
        # 验证上下文被正确传递
        call_args = mock_post.call_args
        assert call_args[1]["json"]["context"] == context

