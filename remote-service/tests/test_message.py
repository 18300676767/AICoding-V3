"""
消息处理模块测试
"""

import pytest

from backend.src.modules.message.models import (
    ChatMessage,
    ChatRequest,
    ChatResponse,
    ErrorResponse,
    FileContext,
)
from backend.src.modules.message.validator import MessageValidator, validate_chat_request
from backend.src.modules.message.serializer import MessageSerializer


def test_chat_message():
    """测试聊天消息模型"""
    msg = ChatMessage(role="user", content="Hello")
    assert msg.role == "user"
    assert msg.content == "Hello"

    # 测试内容验证
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        ChatMessage(role="user", content="")


def test_file_context():
    """测试文件上下文模型"""
    file_ctx = FileContext(path="src/app.py", content="print('hello')")
    assert file_ctx.path == "src/app.py"
    assert file_ctx.content == "print('hello')"

    # 测试路径验证
    with pytest.raises(ValueError, match="文件路径必须是相对路径"):
        FileContext(path="../app.py", content="test")

    with pytest.raises(ValueError, match="文件路径必须是相对路径"):
        FileContext(path="/app.py", content="test")


def test_chat_request():
    """测试聊天请求模型"""
    request = ChatRequest(message="Hello, world!")
    assert request.message == "Hello, world!"
    assert request.stream is False

    # 测试别名
    request2 = ChatRequest(
        message="Test",
        traceId="test-123",
        workspaceRoot="/path/to/workspace",
    )
    assert request2.trace_id == "test-123"
    assert request2.workspace_root == "/path/to/workspace"

    # 测试消息验证
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        ChatRequest(message="")


def test_chat_response():
    """测试聊天响应模型"""
    response = ChatResponse(message="Hello!")
    assert response.message == "Hello!"
    assert response.done is True


def test_message_validator():
    """测试消息验证器"""
    # 有效请求
    data = {"message": "Hello"}
    request, error = validate_chat_request(data)
    assert request is not None
    assert error is None
    assert request.message == "Hello"

    # 无效请求（缺少 message）
    data = {}
    request, error = validate_chat_request(data)
    assert request is None
    assert error is not None
    assert error.code == "ValidationError"

    # 无效请求（空消息）
    data = {"message": ""}
    request, error = validate_chat_request(data)
    assert request is None
    assert error is not None


def test_workspace_root_validation():
    """测试工作区根目录验证"""
    # 有效路径
    root, valid = MessageValidator.validate_workspace_root("/path/to/workspace")
    assert valid is True
    assert root == "/path/to/workspace"

    # 无效路径（包含 ..）
    root, valid = MessageValidator.validate_workspace_root("../workspace")
    assert valid is False

    # 空路径
    root, valid = MessageValidator.validate_workspace_root(None)
    assert valid is False


def test_message_content_validation():
    """测试消息内容验证"""
    # 有效消息
    msg, error = MessageValidator.validate_message_content("Hello")
    assert msg is not None
    assert error is None

    # 空消息
    msg, error = MessageValidator.validate_message_content("")
    assert msg is None
    assert error is not None

    # 过长消息
    long_msg = "a" * 100001
    msg, error = MessageValidator.validate_message_content(long_msg)
    assert msg is None
    assert error is not None


def test_message_serializer():
    """测试消息序列化器"""
    # 序列化
    request = ChatRequest(message="Hello")
    data = MessageSerializer.serialize(request)
    assert isinstance(data, dict)
    assert data["message"] == "Hello"

    # JSON 序列化
    json_str = MessageSerializer.serialize_to_json(request)
    assert isinstance(json_str, str)
    assert "Hello" in json_str

    # 反序列化
    request2 = MessageSerializer.deserialize_chat_request(data)
    assert request2.message == "Hello"

    # JSON 字符串反序列化
    request3 = MessageSerializer.deserialize_chat_request(json_str)
    assert request3.message == "Hello"


def test_chat_request_with_history():
    """测试带历史记录的聊天请求"""
    history = [
        ChatMessage(role="user", content="First message"),
        ChatMessage(role="assistant", content="Response"),
    ]
    request = ChatRequest(message="Second message", history=history)
    assert len(request.history) == 2
    assert request.history[0].content == "First message"


def test_chat_request_with_files():
    """测试带文件上下文的聊天请求"""
    files = [
        FileContext(path="src/app.py", content="print('hello')"),
        FileContext(path="tests/test_app.py", content="def test(): pass"),
    ]
    request = ChatRequest(message="Modify app.py", files=files)
    assert len(request.files) == 2
    assert request.files[0].path == "src/app.py"

