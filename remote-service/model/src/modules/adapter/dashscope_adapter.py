"""
阿里灵积（DashScope）适配器
支持阿里云 DashScope API
"""

import json
from typing import Any, AsyncGenerator, Optional

import httpx

from backend.src.config import get_config
from backend.src.logger import get_logger

from .base import LLMAdapter, LLMResponse, LLMStreamChunk

logger = get_logger(__name__)


class DashScopeAdapter(LLMAdapter):
    """DashScope API 适配器"""

    def __init__(self, api_key: Optional[str] = None, base_url: Optional[str] = None):
        """
        初始化 DashScope 适配器

        Args:
            api_key: API 密钥
            base_url: API 基础 URL
        """
        config = get_config()
        self.api_key = api_key or config.llm.dashscope_api_key
        self.base_url = base_url or config.llm.dashscope_base_url
        self.timeout = config.llm.timeout
        self.max_retries = config.llm.max_retries

        if not self.api_key:
            raise ValueError("DashScope API key is required")

        self.client = httpx.AsyncClient(
            base_url=self.base_url,
            timeout=self.timeout,
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
                "X-DashScope-SSE": "enable",  # 启用 SSE
            },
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
            model = "qwen-turbo"

        temperature = temperature or get_config().llm.temperature

        payload = {
            "model": model,
            "input": {"messages": messages},
            "parameters": {
                "temperature": temperature,
            },
        }

        if max_tokens:
            payload["parameters"]["max_tokens"] = max_tokens

        if tools:
            payload["input"]["tools"] = tools

        try:
            response = await self.client.post("/services/aigc/text-generation/generation", json=payload)
            response.raise_for_status()
            data = response.json()

            output = data.get("output", {})
            choices = output.get("choices", [])
            if not choices:
                raise ValueError("No choices in response")

            message = choices[0].get("message", {})
            content = message.get("content", "")

            tool_calls = message.get("tool_calls")
            if tool_calls:
                tool_calls = [
                    {
                        "id": tc.get("id", ""),
                        "type": tc.get("type", "function"),
                        "function": {
                            "name": tc.get("function", {}).get("name", ""),
                            "arguments": json.dumps(tc.get("function", {}).get("arguments", {})),
                        },
                    }
                    for tc in tool_calls
                ]

            usage = output.get("usage")
            if usage:
                usage = {
                    "prompt_tokens": usage.get("input_tokens", 0),
                    "completion_tokens": usage.get("output_tokens", 0),
                    "total_tokens": usage.get("total_tokens", 0),
                }

            return LLMResponse(
                message=content,
                model=model,
                done=True,
                tool_calls=tool_calls,
                usage=usage,
            )
        except Exception as e:
            logger.error("dashscope.chat.error", message=str(e), exc_info=True)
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
            model = "qwen-turbo"

        temperature = temperature or get_config().llm.temperature

        payload = {
            "model": model,
            "input": {"messages": messages},
            "parameters": {
                "temperature": temperature,
                "incremental_output": True,
            },
        }

        if max_tokens:
            payload["parameters"]["max_tokens"] = max_tokens

        if tools:
            payload["input"]["tools"] = tools

        try:
            async with self.client.stream(
                "POST", "/services/aigc/text-generation/generation", json=payload
            ) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if not line or not line.startswith("data: "):
                        continue

                    data_str = line[6:]
                    if data_str == "[DONE]":
                        yield LLMStreamChunk(content="", done=True)
                        break

                    try:
                        data = json.loads(data_str)
                        output = data.get("output", {})
                        choices = output.get("choices", [])
                        if not choices:
                            continue

                        delta = choices[0].get("delta", {})
                        content = delta.get("content", "")

                        tool_calls = delta.get("tool_calls")
                        if tool_calls:
                            tool_calls = [
                                {
                                    "id": tc.get("id", ""),
                                    "type": tc.get("type", "function"),
                                    "function": {
                                        "name": tc.get("function", {}).get("name", ""),
                                        "arguments": json.dumps(tc.get("function", {}).get("arguments", {})),
                                    },
                                }
                                for tc in tool_calls
                            ]

                        yield LLMStreamChunk(
                            content=content,
                            done=choices[0].get("finish_reason") is not None,
                            tool_calls=tool_calls,
                        )
                    except json.JSONDecodeError:
                        continue
        except Exception as e:
            logger.error("dashscope.chat_stream.error", message=str(e), exc_info=True)
            raise

    def supports_function_calling(self) -> bool:
        """DashScope 支持 Function Calling"""
        return True

