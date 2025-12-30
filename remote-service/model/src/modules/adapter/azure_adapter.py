"""
Azure OpenAI 适配器
支持 Azure OpenAI API
"""

from typing import Any, AsyncGenerator, Optional

from openai import AsyncAzureOpenAI

from backend.src.config import get_config
from backend.src.logger import get_logger

from .base import LLMAdapter, LLMResponse, LLMStreamChunk

logger = get_logger(__name__)


class AzureOpenAIAdapter(LLMAdapter):
    """Azure OpenAI API 适配器"""

    def __init__(
        self,
        endpoint: Optional[str] = None,
        api_key: Optional[str] = None,
        api_version: Optional[str] = None,
    ):
        """
        初始化 Azure OpenAI 适配器

        Args:
            endpoint: Azure OpenAI 端点
            api_key: API 密钥
            api_version: API 版本
        """
        config = get_config()
        self.endpoint = endpoint or config.llm.azure_openai_endpoint
        self.api_key = api_key or config.llm.azure_openai_api_key
        self.api_version = api_version or config.llm.azure_openai_api_version
        self.timeout = config.llm.timeout
        self.max_retries = config.llm.max_retries

        if not self.endpoint or not self.api_key:
            raise ValueError("Azure OpenAI endpoint and API key are required")

        self.client = AsyncAzureOpenAI(
            azure_endpoint=self.endpoint,
            api_key=self.api_key,
            api_version=self.api_version,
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
        if not model:
            raise ValueError("Model is required for Azure OpenAI")

        temperature = temperature or get_config().llm.temperature

        try:
            response = await self.client.chat.completions.create(
                model=model,
                messages=messages,  # type: ignore
                temperature=temperature,
                max_tokens=max_tokens,
                tools=tools,  # type: ignore
                tool_choice=tool_choice,  # type: ignore
            )

            message = response.choices[0].message
            content = message.content or ""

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
            logger.error("azure.chat.error", message=str(e), exc_info=True)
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
        if not model:
            raise ValueError("Model is required for Azure OpenAI")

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
                if not chunk.choices:
                    continue

                delta = chunk.choices[0].delta
                content = delta.content or ""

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
            logger.error("azure.chat_stream.error", message=str(e), exc_info=True)
            raise

    def supports_function_calling(self) -> bool:
        """Azure OpenAI 支持 Function Calling"""
        return True

