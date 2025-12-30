"""
WebSocket 消息处理器测试
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
import json

from src.modules.communication.websocket.handler import WebSocketHandler
from src.modules.communication.websocket.protocol import MessageType, WebSocketMessage, ToolRequestMessage


@pytest.fixture
def mock_websocket():
    """创建模拟 WebSocket"""
    websocket = AsyncMock()
    websocket.send_json = AsyncMock()
    return websocket


@pytest.fixture
def handler(mock_websocket):
    """创建 WebSocket 处理器"""
    return WebSocketHandler(mock_websocket)


@pytest.mark.asyncio
async def test_handle_tool_request(handler):
    """测试处理工具调用请求"""
    message_data = {
        "type": MessageType.TOOL_REQUEST,
        "id": "req_123",
        "data": {
            "tool_name": "read_file",
            "parameters": {
                "file_path": "test.txt"
            },
            "context": {}
        }
    }
    
    with patch("src.modules.communication.websocket.handler.tool_executor") as mock_executor:
        mock_result = MagicMock()
        mock_result.success = True
        mock_result.data = {"content": "test"}
        mock_result.error = None
        mock_result.metadata = {}
        mock_executor.execute = AsyncMock(return_value=mock_result)
        
        response = await handler.handle_message(json.dumps(message_data))
        
        assert response is not None
        assert response.type == MessageType.TOOL_RESPONSE
        assert response.data["success"] is True


@pytest.mark.asyncio
async def test_handle_file_save(handler):
    """测试处理文件保存请求"""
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
        
        response = await handler.handle_message(json.dumps(message_data))
        
        assert response is not None
        assert response.type == MessageType.FILE_SAVE_RESPONSE
        assert response.data["success"] is True


@pytest.mark.asyncio
async def test_handle_ping(handler):
    """测试处理心跳消息"""
    message_data = {
        "type": MessageType.PING,
        "id": "ping_123",
        "data": {}
    }
    
    response = await handler.handle_message(json.dumps(message_data))
    
    assert response is not None
    assert response.type == MessageType.PONG


@pytest.mark.asyncio
async def test_handle_invalid_json(handler):
    """测试处理无效 JSON"""
    response = await handler.handle_message("invalid json")
    
    assert response is not None
    assert response.type == MessageType.ERROR
    assert "JSON 解析失败" in response.data["error"]


@pytest.mark.asyncio
async def test_handle_unknown_message_type(handler):
    """测试处理未知消息类型"""
    message_data = {
        "type": "unknown_type",
        "id": "req_123",
        "data": {}
    }
    
    response = await handler.handle_message(json.dumps(message_data))
    
    assert response is not None
    assert response.type == MessageType.ERROR
    # Pydantic 验证错误会在解析时抛出，所以错误消息会是验证错误
    assert "error" in response.data["error"].lower() or "validation" in response.data["error"].lower()


@pytest.mark.asyncio
async def test_send_message(handler):
    """测试发送消息"""
    message = WebSocketMessage(
        type=MessageType.PONG,
        data={"message": "test"}
    )
    
    await handler.send_message(message)
    
    handler.websocket.send_json.assert_called_once()


@pytest.mark.asyncio
async def test_send_message_error(handler):
    """测试发送消息错误"""
    handler.websocket.send_json.side_effect = Exception("Send error")
    
    message = WebSocketMessage(
        type=MessageType.PONG,
        data={}
    )
    
    # 应该不会抛出异常，只是记录错误
    await handler.send_message(message)

