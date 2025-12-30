"""
消息序列化/反序列化
处理消息的 JSON 序列化和反序列化
"""

import json
from typing import Any

from pydantic import BaseModel

from .models import ChatMessage, ChatRequest, ChatResponse, ErrorResponse


class MessageSerializer:
    """消息序列化器"""

    @staticmethod
    def serialize(model: BaseModel) -> dict[str, Any]:
        """
        序列化 Pydantic 模型为字典

        Args:
            model: Pydantic 模型实例

        Returns:
            序列化后的字典
        """
        return model.model_dump(by_alias=True, exclude_none=True)

    @staticmethod
    def serialize_to_json(model: BaseModel, indent: int | None = None) -> str:
        """
        序列化 Pydantic 模型为 JSON 字符串

        Args:
            model: Pydantic 模型实例
            indent: JSON 缩进（None 表示紧凑格式）

        Returns:
            JSON 字符串
        """
        return json.dumps(
            model.model_dump(by_alias=True, exclude_none=True),
            indent=indent,
            ensure_ascii=False,
        )

    @staticmethod
    def deserialize_chat_request(data: dict[str, Any] | str) -> ChatRequest:
        """
        反序列化聊天请求

        Args:
            data: 字典或 JSON 字符串

        Returns:
            ChatRequest 实例
        """
        if isinstance(data, str):
            data = json.loads(data)
        return ChatRequest(**data)

    @staticmethod
    def deserialize_chat_message(data: dict[str, Any] | str) -> ChatMessage:
        """
        反序列化聊天消息

        Args:
            data: 字典或 JSON 字符串

        Returns:
            ChatMessage 实例
        """
        if isinstance(data, str):
            data = json.loads(data)
        return ChatMessage(**data)

    @staticmethod
    def deserialize_chat_response(data: dict[str, Any] | str) -> ChatResponse:
        """
        反序列化聊天响应

        Args:
            data: 字典或 JSON 字符串

        Returns:
            ChatResponse 实例
        """
        if isinstance(data, str):
            data = json.loads(data)
        return ChatResponse(**data)

    @staticmethod
    def deserialize_error_response(data: dict[str, Any] | str) -> ErrorResponse:
        """
        反序列化错误响应

        Args:
            data: 字典或 JSON 字符串

        Returns:
            ErrorResponse 实例
        """
        if isinstance(data, str):
            data = json.loads(data)
        return ErrorResponse(**data)

