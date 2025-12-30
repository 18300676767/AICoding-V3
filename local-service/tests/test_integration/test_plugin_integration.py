"""
Plugin 集成测试
测试 Local Service 与 Plugin 的互动
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
import json

from src.modules.plugin_proxy.client import PluginClient, get_plugin_client
from src.modules.communication.websocket.server import WebSocketManager, websocket_manager
from src.modules.communication.websocket.handler import WebSocketHandler
from src.modules.communication.websocket.protocol import MessageType, create_message, ToolRequestMessage, FileSaveMessage


@pytest.fixture
def mock_websocket():
    """创建模拟 WebSocket"""
    websocket = AsyncMock()
    websocket.send_json = AsyncMock()
    websocket.accept = AsyncMock()
    websocket.receive_text = AsyncMock()
    return websocket


@pytest.fixture
def mock_handler(mock_websocket):
    """创建模拟 WebSocket 处理器"""
    handler = WebSocketHandler(mock_websocket)
    handler.client_id = "test_client"
    return handler


@pytest.mark.asyncio
async def test_plugin_tool_call_integration(mock_handler):
    """测试调用 Plugin 工具的完整流程"""
    # 注册处理器
    websocket_manager._connections.clear()
    websocket_manager.register("test_client", mock_handler)
    
    client = PluginClient(client_id="test_client")
    
    # 模拟发送消息
    with patch.object(mock_handler, "send_message", new_callable=AsyncMock) as mock_send:
        result = await client.call_tool(
            tool_name="plugin_save_file",
            parameters={"file_path": "test.txt", "content": "test"}
        )
        
        assert result["success"] is True
        mock_send.assert_called_once()
        
        # 验证消息格式
        call_args = mock_send.call_args[0][0]
        assert call_args.type == MessageType.TOOL_REQUEST
        assert call_args.data["tool_name"] == "plugin_save_file"
        assert call_args.data["parameters"]["file_path"] == "test.txt"


@pytest.mark.asyncio
async def test_plugin_file_save_integration(mock_handler):
    """测试 Plugin 文件保存的完整流程"""
    websocket_manager._connections.clear()
    websocket_manager.register("test_client", mock_handler)
    
    client = PluginClient(client_id="test_client")
    
    with patch.object(mock_handler, "send_message", new_callable=AsyncMock) as mock_send:
        result = await client.save_file(
            file_path="test.txt",
            content="test content",
            encoding="utf-8"
        )
        
        assert result["success"] is True
        mock_send.assert_called_once()
        
        # 验证消息格式
        call_args = mock_send.call_args[0][0]
        assert call_args.type == MessageType.FILE_SAVE
        assert call_args.data["file_path"] == "test.txt"
        assert call_args.data["content"] == "test content"
        assert call_args.data["encoding"] == "utf-8"


@pytest.mark.asyncio
async def test_plugin_websocket_message_flow(mock_websocket):
    """测试 Plugin WebSocket 消息流转"""
    handler = WebSocketHandler(mock_websocket)
    handler.client_id = "test_client"
    
    # 模拟接收工具调用请求
    message_data = {
        "type": MessageType.TOOL_REQUEST,
        "id": "req_123",
        "data": {
            "tool_name": "read_file",
            "parameters": {"file_path": "test.txt"},
            "context": {}
        }
    }
    
    with patch("src.modules.communication.websocket.handler.tool_executor") as mock_executor:
        mock_result = MagicMock()
        mock_result.success = True
        mock_result.data = {"content": "file content"}
        mock_result.error = None
        mock_result.metadata = {}
        mock_executor.execute = AsyncMock(return_value=mock_result)
        
        # 处理消息
        response = await handler.handle_message(json.dumps(message_data))
        
        # 验证响应
        assert response is not None
        assert response.type == MessageType.TOOL_RESPONSE
        assert response.data["success"] is True
        assert response.data["data"]["content"] == "file content"


@pytest.mark.asyncio
async def test_plugin_file_save_message_flow(mock_websocket):
    """测试 Plugin 文件保存消息流转"""
    handler = WebSocketHandler(mock_websocket)
    handler.client_id = "test_client"
    
    # 模拟接收文件保存请求
    message_data = {
        "type": MessageType.FILE_SAVE,
        "id": "save_123",
        "data": {
            "file_path": "test.txt",
            "content": "test content",
            "encoding": "utf-8"
        }
    }
    
    with patch("src.modules.file_system.writer.FileWriter") as mock_writer_class:
        mock_writer = AsyncMock()
        mock_writer.write_file = AsyncMock(return_value=(True, None, "/path/to/test.txt"))
        mock_writer_class.return_value = mock_writer
        
        # 处理消息
        response = await handler.handle_message(json.dumps(message_data))
        
        # 验证响应
        assert response is not None
        assert response.type == MessageType.FILE_SAVE_RESPONSE
        assert response.data["success"] is True
        assert response.data["file_path"] == "/path/to/test.txt"


@pytest.mark.asyncio
async def test_plugin_multiple_connections():
    """测试多个 Plugin 连接"""
    websocket_manager._connections.clear()
    
    handler1 = MagicMock()
    handler1.client_id = "client1"
    handler2 = MagicMock()
    handler2.client_id = "client2"
    
    websocket_manager.register("client1", handler1)
    websocket_manager.register("client2", handler2)
    
    # 使用第一个连接
    client = PluginClient()
    connections = websocket_manager.list_connections()
    assert len(connections) == 2
    assert "client1" in connections
    assert "client2" in connections


@pytest.mark.asyncio
async def test_plugin_connection_lifecycle():
    """测试 Plugin 连接生命周期"""
    websocket_manager._connections.clear()
    
    handler = MagicMock()
    handler.client_id = "test_client"
    
    # 注册连接
    websocket_manager.register("test_client", handler)
    assert "test_client" in websocket_manager.list_connections()
    
    # 获取处理器
    retrieved = websocket_manager.get_handler("test_client")
    assert retrieved is handler
    
    # 注销连接
    websocket_manager.unregister("test_client")
    assert "test_client" not in websocket_manager.list_connections()


@pytest.mark.asyncio
async def test_plugin_ping_pong():
    """测试 Plugin 心跳机制"""
    handler = WebSocketHandler(MagicMock())
    
    # 发送 PING
    ping_message = {
        "type": MessageType.PING,
        "id": "ping_123",
        "data": {}
    }
    
    response = await handler.handle_message(json.dumps(ping_message))
    
    # 验证 PONG 响应
    assert response is not None
    assert response.type == MessageType.PONG
    assert response.id == "ping_123"


@pytest.mark.asyncio
async def test_plugin_error_handling(mock_websocket):
    """测试 Plugin 错误处理"""
    handler = WebSocketHandler(mock_websocket)
    
    # 发送无效消息
    invalid_message = "invalid json"
    response = await handler.handle_message(invalid_message)
    
    assert response is not None
    assert response.type == MessageType.ERROR
    assert "JSON 解析失败" in response.data["error"]


def test_plugin_client_factory():
    """测试 Plugin 客户端工厂函数"""
    client1 = get_plugin_client("client1")
    client2 = get_plugin_client("client2")
    
    assert client1.client_id == "client1"
    assert client2.client_id == "client2"
    
    # 无参数时创建新实例
    client3 = get_plugin_client()
    assert client3.client_id is None

