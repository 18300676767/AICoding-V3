"""
HTTP 客户端测试
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
import httpx

from src.modules.communication.http.client import RemoteServiceClient


@pytest.mark.asyncio
async def test_call_tool_success():
    """测试成功调用工具"""
    client = RemoteServiceClient(base_url="http://test.example.com")
    
    mock_response = MagicMock()
    mock_response.json = MagicMock(return_value={
        "success": True,
        "data": {"result": "test"},
    })
    mock_response.raise_for_status = MagicMock()
    
    with patch.object(client.client, "post", new_callable=AsyncMock) as mock_post:
        mock_post.return_value = mock_response
        
        result = await client.call_tool("test_tool", {"param": "value"})
        
        assert result["success"] is True
        assert result["data"]["result"] == "test"
        mock_post.assert_called_once()


@pytest.mark.asyncio
async def test_call_tool_http_error():
    """测试 HTTP 错误"""
    client = RemoteServiceClient(base_url="http://test.example.com")
    
    with patch.object(client.client, "post", new_callable=AsyncMock) as mock_post:
        mock_post.side_effect = httpx.HTTPError("Connection error")
        
        with pytest.raises(httpx.HTTPError):
            await client.call_tool("test_tool", {"param": "value"})


@pytest.mark.asyncio
async def test_health_check_success():
    """测试健康检查成功"""
    client = RemoteServiceClient(base_url="http://test.example.com")
    
    mock_response = MagicMock()
    mock_response.json = MagicMock(return_value={"status": "healthy"})
    mock_response.raise_for_status = MagicMock()
    
    with patch.object(client.client, "get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_response
        
        result = await client.health_check()
        
        assert result["status"] == "healthy"
        mock_get.assert_called_once()


@pytest.mark.asyncio
async def test_health_check_error():
    """测试健康检查错误"""
    client = RemoteServiceClient(base_url="http://test.example.com")
    
    with patch.object(client.client, "get", new_callable=AsyncMock) as mock_get:
        mock_get.side_effect = Exception("Connection error")
        
        with pytest.raises(Exception):
            await client.health_check()


@pytest.mark.asyncio
async def test_close_client():
    """测试关闭客户端"""
    client = RemoteServiceClient(base_url="http://test.example.com")
    
    with patch.object(client.client, "aclose") as mock_close:
        await client.close()
        mock_close.assert_called_once()

