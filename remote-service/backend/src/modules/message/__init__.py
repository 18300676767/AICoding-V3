"""
消息处理模块（M01）
定义消息协议、验证器、序列化/反序列化
"""

from .models import (
    ChatMessage,
    ChatRequest,
    ChatResponse,
    FileContext,
    ToolCall,
    ToolCallRequest,
    ToolCallResponse,
    ErrorResponse,
)
from .validator import MessageValidator, validate_chat_request
from .serializer import MessageSerializer

__all__ = [
    "ChatMessage",
    "ChatRequest",
    "ChatResponse",
    "FileContext",
    "ToolCall",
    "ToolCallRequest",
    "ToolCallResponse",
    "ErrorResponse",
    "MessageValidator",
    "validate_chat_request",
    "MessageSerializer",
]

