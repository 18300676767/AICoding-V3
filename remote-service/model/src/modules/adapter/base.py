"""
LLM 适配器基类
定义所有 LLM 适配器的通用接口
"""

from abc import ABC, abstractmethod
from typing import Any, AsyncGenerator, Optional

from pydantic import BaseModel


class LLMStreamChunk(BaseModel):
    """流式响应块"""

    content: str = ""
    done: bool = False
    tool_calls: Optional[list[dict[str, Any]]] = None


class LLMResponse(BaseModel):
    """LLM 响应"""

    message: str
    model: Optional[str] = None
    done: bool = True
    tool_calls: Optional[list[dict[str, Any]]] = None
    usage: Optional[dict[str, int]] = None  # tokens, prompt_tokens, completion_tokens


class LLMAdapter(ABC):
    """LLM 适配器基类"""

    @abstractmethod
    async def chat(
        self,
        messages: list[dict[str, str]],
        model: Optional[str] = None,
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
        tools: Optional[list[dict[str, Any]]] = None,
        tool_choice: Optional[str] = None,
    ) -> LLMResponse:
        """
        发送聊天请求（非流式）

        Args:
            messages: 消息列表
            model: 模型名称
            temperature: 温度参数
            max_tokens: 最大 token 数
            tools: 工具定义列表
            tool_choice: 工具选择策略

        Returns:
            LLM 响应
        """
        pass

    @abstractmethod
    async def chat_stream(
        self,
        messages: list[dict[str, str]],
        model: Optional[str] = None,
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
        tools: Optional[list[dict[str, Any]]] = None,
        tool_choice: Optional[str] = None,
    ) -> AsyncGenerator[LLMStreamChunk, None]:
        """
        发送聊天请求（流式）

        Args:
            messages: 消息列表
            model: 模型名称
            temperature: 温度参数
            max_tokens: 最大 token 数
            tools: 工具定义列表
            tool_choice: 工具选择策略

        Yields:
            LLM 流式响应块
        """
        pass

    @abstractmethod
    def supports_function_calling(self) -> bool:
        """是否支持 Function Calling"""
        pass

