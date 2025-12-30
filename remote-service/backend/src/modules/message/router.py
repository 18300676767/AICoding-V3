"""
消息路由基础
定义消息路由规则和处理器接口
"""

from abc import ABC, abstractmethod
from typing import Any

from .models import ChatRequest, ChatResponse, ErrorResponse


class MessageHandler(ABC):
    """消息处理器接口"""

    @abstractmethod
    async def handle(self, request: ChatRequest) -> ChatResponse | ErrorResponse:
        """
        处理消息请求

        Args:
            request: 聊天请求

        Returns:
            聊天响应或错误响应
        """
        pass


class MessageRouter:
    """消息路由器"""

    def __init__(self):
        self._handlers: dict[str, MessageHandler] = {}

    def register(self, route: str, handler: MessageHandler) -> None:
        """
        注册消息处理器

        Args:
            route: 路由标识
            handler: 消息处理器
        """
        self._handlers[route] = handler

    async def route(self, route: str, request: ChatRequest) -> ChatResponse | ErrorResponse:
        """
        路由消息请求

        Args:
            route: 路由标识
            request: 聊天请求

        Returns:
            聊天响应或错误响应
        """
        handler = self._handlers.get(route)
        if not handler:
            return ErrorResponse(
                code="RouteNotFound",
                message=f"路由 '{route}' 未找到",
            )
        return await handler.handle(request)

