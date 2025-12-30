"""
WebSocket 协议测试
"""

import pytest
from src.modules.communication.websocket.protocol import (
    MessageType,
    WebSocketMessage,
    ToolRequestMessage,
    ToolResponseMessage,
    FileSaveMessage,
    create_message,
)


def test_message_type_enum():
    """测试消息类型枚举"""
    assert MessageType.TOOL_REQUEST == "tool_request"
    assert MessageType.TOOL_RESPONSE == "tool_response"
    assert MessageType.FILE_SAVE == "file_save"
    assert MessageType.PING == "ping"
    assert MessageType.PONG == "pong"
    assert MessageType.ERROR == "error"


def test_websocket_message():
    """测试 WebSocket 消息"""
    import time
    message = WebSocketMessage(
        type=MessageType.PING,
        id="msg_123",
        data={"test": "data"},
        timestamp=time.time()
    )
    
    assert message.type == MessageType.PING
    assert message.id == "msg_123"
    assert message.data == {"test": "data"}
    assert message.timestamp is not None


def test_tool_request_message():
    """测试工具调用请求消息"""
    request = ToolRequestMessage(
        tool_name="read_file",
        parameters={"file_path": "test.txt"},
        context={"workspace_root": "/path"}
    )
    
    assert request.tool_name == "read_file"
    assert request.parameters == {"file_path": "test.txt"}
    assert request.context == {"workspace_root": "/path"}


def test_tool_response_message():
    """测试工具调用响应消息"""
    response = ToolResponseMessage(
        success=True,
        data={"result": "test"},
        error=None,
        metadata={}
    )
    
    assert response.success is True
    assert response.data == {"result": "test"}
    assert response.error is None


def test_file_save_message():
    """测试文件保存消息"""
    file_save = FileSaveMessage(
        file_path="test.txt",
        content="test content",
        encoding="utf-8"
    )
    
    assert file_save.file_path == "test.txt"
    assert file_save.content == "test content"
    assert file_save.encoding == "utf-8"


def test_create_message():
    """测试创建消息"""
    message = create_message(
        MessageType.PING,
        {"test": "data"},
        msg_id="msg_123"
    )
    
    assert message.type == MessageType.PING
    assert message.id == "msg_123"
    assert message.data == {"test": "data"}
    assert message.timestamp is not None


def test_create_message_without_id():
    """测试创建消息（无 ID）"""
    message = create_message(
        MessageType.PONG,
        {"message": "pong"}
    )
    
    assert message.type == MessageType.PONG
    assert message.id is None
    assert message.data == {"message": "pong"}

