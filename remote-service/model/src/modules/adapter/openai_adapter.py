"""
OpenAI 适配器
支持 OpenAI API 和兼容 OpenAI 格式的 API
"""

import json
from typing import Any, AsyncGenerator, Optional

from openai import AsyncOpenAI
from openai.types.chat import ChatCompletion, ChatCompletionChunk

from backend.src.config import get_config
from backend.src.logger import get_logger

from .base import LLMAdapter, LLMResponse, LLMStreamChunk

logger = get_logger(__name__)


class OpenAIAdapter(LLMAdapter):
    """OpenAI API 适配器"""

    def __init__(self, api_key: Optional[str] = None, base_url: Optional[str] = None):
        """
        初始化 OpenAI 适配器

        Args:
            api_key: API 密钥
            base_url: API 基础 URL（可选，用于兼容 OpenAI 格式的 API）
        """
        config = get_config()
        self.api_key = api_key or config.llm.openai_api_key
        self.base_url = base_url or config.llm.openai_base_url
        self.default_model = config.llm.openai_default_model
        self.timeout = config.llm.timeout
        self.max_retries = config.llm.max_retries

        if not self.api_key:
            raise ValueError("OpenAI API key is required")

        self.client = AsyncOpenAI(
            api_key=self.api_key,
            base_url=self.base_url,
            timeout=self.timeout,
            max_retries=self.max_retries,
        )

    async def chat(
        self,
        messages: list[dict[str, str]],
        model: Optional[str] = None,
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
        tools: Optional[list[dict[str, Any]]] = None,
        tool_choice: Optional[str] = None,
    ) -> LLMResponse:
        """发送聊天请求（非流式）"""
        model = model or self.default_model
        temperature = temperature or get_config().llm.temperature

        try:
            response: ChatCompletion = await self.client.chat.completions.create(
                model=model,
                messages=messages,  # type: ignore
                temperature=temperature,
                max_tokens=max_tokens,
                tools=tools,  # type: ignore
                tool_choice=tool_choice,  # type: ignore
            )

            # 提取响应内容
            message = response.choices[0].message
            content = message.content or ""

            # 提取工具调用
            tool_calls = None
            if message.tool_calls:
                tool_calls = []
                for tc in message.tool_calls:
                    tool_calls.append({
                        "id": tc.id,
                        "type": tc.type,
                        "function": {
                            "name": tc.function.name,
                            "arguments": tc.function.arguments,
                        },
                    })

            # 提取使用情况
            usage = None
            if response.usage:
                usage = {
                    "prompt_tokens": response.usage.prompt_tokens,
                    "completion_tokens": response.usage.completion_tokens,
                    "total_tokens": response.usage.total_tokens,
                }

            return LLMResponse(
                message=content,
                model=response.model,
                done=True,
                tool_calls=tool_calls,
                usage=usage,
            )
        except Exception as e:
            logger.error("openai.chat.error", message=str(e), exc_info=True)
            raise

    async def chat_stream(
        self,
        messages: list[dict[str, str]],
        model: Optional[str] = None,
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
        tools: Optional[list[dict[str, Any]]] = None,
        tool_choice: Optional[str] = None,
    ) -> AsyncGenerator[LLMStreamChunk, None]:
        """发送聊天请求（流式）"""
        model = model or self.default_model
        temperature = temperature or get_config().llm.temperature

        try:
            stream = await self.client.chat.completions.create(
                model=model,
                messages=messages,  # type: ignore
                temperature=temperature,
                max_tokens=max_tokens,
                tools=tools,  # type: ignore
                tool_choice=tool_choice,  # type: ignore
                stream=True,
            )

            async for chunk in stream:
                chunk: ChatCompletionChunk
                if not chunk.choices:
                    continue

                delta = chunk.choices[0].delta
                content = delta.content or ""

                # 提取工具调用
                tool_calls = None
                if delta.tool_calls:
                    tool_calls = []
                    for tc in delta.tool_calls:
                        tool_calls.append({
                            "id": tc.id or "",
                            "type": tc.type or "function",
                            "function": {
                                "name": tc.function.name or "",
                                "arguments": tc.function.arguments or "",
                            },
                        })

                yield LLMStreamChunk(
                    content=content,
                    done=chunk.choices[0].finish_reason is not None,
                    tool_calls=tool_calls,
                )
        except Exception as e:
            logger.error("openai.chat_stream.error", message=str(e), exc_info=True)
            raise

    def supports_function_calling(self) -> bool:
        """OpenAI 支持 Function Calling"""
        return True

