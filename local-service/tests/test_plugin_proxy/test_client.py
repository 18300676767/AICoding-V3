"""
Plugin 客户端测试
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from src.modules.plugin_proxy.client import PluginClient
from src.modules.communication.websocket.server import WebSocketManager


@pytest.mark.asyncio
async def test_call_tool_with_client_id():
    """测试使用 client_id 调用工具"""
    client = PluginClient(client_id="test_client")
    
    with patch.object(WebSocketManager, "get_handler") as mock_get_handler:
        handler = AsyncMock()
        mock_get_handler.return_value = handler
        
        result = await client.call_tool("test_tool", {"param": "value"})
        
        assert result["success"] is True
        mock_get_handler.assert_called_once_with("test_client")


@pytest.mark.asyncio
async def test_call_tool_without_client_id():
    """测试没有 client_id 时调用工具"""
    client = PluginClient()
    
    with patch.object(WebSocketManager, "list_connections") as mock_list:
        with patch.object(WebSocketManager, "get_handler") as mock_get_handler:
            mock_list.return_value = ["client1"]
            handler = AsyncMock()
            mock_get_handler.return_value = handler
            
            result = await client.call_tool("test_tool", {"param": "value"})
            
            assert result["success"] is True
            mock_get_handler.assert_called_once_with("client1")


@pytest.mark.asyncio
async def test_call_tool_no_connections():
    """测试没有连接时调用工具"""
    client = PluginClient()
    
    with patch.object(WebSocketManager, "list_connections") as mock_list:
        mock_list.return_value = []
        
        result = await client.call_tool("test_tool", {"param": "value"})
        
        assert result["success"] is False
        assert "没有可用的" in result["error"]


@pytest.mark.asyncio
async def test_save_file_with_client_id():
    """测试使用 client_id 保存文件"""
    client = PluginClient(client_id="test_client")
    
    with patch.object(WebSocketManager, "get_handler") as mock_get_handler:
        handler = AsyncMock()
        mock_get_handler.return_value = handler
        
        result = await client.save_file("test.txt", "content")
        
        assert result["success"] is True
        mock_get_handler.assert_called_once_with("test_client")


@pytest.mark.asyncio
async def test_save_file_without_client_id():
    """测试没有 client_id 时保存文件"""
    client = PluginClient()
    
    with patch.object(WebSocketManager, "list_connections") as mock_list:
        with patch.object(WebSocketManager, "get_handler") as mock_get_handler:
            mock_list.return_value = ["client1"]
            handler = AsyncMock()
            mock_get_handler.return_value = handler
            
            result = await client.save_file("test.txt", "content")
            
            assert result["success"] is True
            mock_get_handler.assert_called_once_with("client1")


@pytest.mark.asyncio
async def test_save_file_no_connections():
    """测试没有连接时保存文件"""
    client = PluginClient()
    
    with patch.object(WebSocketManager, "list_connections") as mock_list:
        mock_list.return_value = []
        
        result = await client.save_file("test.txt", "content")
        
        assert result["success"] is False
        assert "没有可用的" in result["error"]

