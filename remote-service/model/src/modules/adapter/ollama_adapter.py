"""
Ollama 适配器
支持本地 Ollama API（兼容 OpenAI 格式）
"""

import json
from typing import Any, AsyncGenerator, Optional

from openai import AsyncOpenAI
from openai.types.chat import ChatCompletion, ChatCompletionChunk

from backend.src.config import get_config
from backend.src.logger import get_logger

from .base import LLMAdapter, LLMResponse, LLMStreamChunk

logger = get_logger(__name__)


class OllamaAdapter(LLMAdapter):
    """Ollama API 适配器（兼容 OpenAI 格式）"""

    def __init__(self, base_url: Optional[str] = None, model: Optional[str] = None):
        """
        初始化 Ollama 适配器

        Args:
            base_url: Ollama API 基础 URL（默认: http://127.0.0.1:11434/v1）
            model: 默认模型名称
        """
        config = get_config()
        # 如果 base_url 为 None，使用配置或默认值
        # 注意：根据用户规则，默认使用 127.0.0.1 而不是 localhost
        if base_url is None:
            self.base_url = config.llm.ollama_base_url or "http://127.0.0.1:11434/v1"
        else:
            self.base_url = base_url
        # 如果 model 为 None，使用配置的默认模型
        if model is None:
            self.default_model = config.llm.ollama_default_model
        else:
            self.default_model = model
        self.timeout = config.llm.timeout
        self.max_retries = config.llm.max_retries

        # 记录配置信息
        logger.info(
            "ollama.adapter.init",
            message="初始化 Ollama 适配器",
            base_url=self.base_url,
            model=self.default_model,
            timeout=self.timeout,
            max_retries=self.max_retries
        )

        # Ollama 不需要 API key，但 OpenAI 客户端需要一个占位符
        self.client = AsyncOpenAI(
            api_key="ollama",  # Ollama 不需要真实的 API key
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
            # 构建请求参数
            create_kwargs = {
                "model": model,
                "messages": messages,  # type: ignore
                "temperature": temperature,
            }
            
            if max_tokens:
                create_kwargs["max_tokens"] = max_tokens
            
            # 如果提供了 tools，传递给 API（Ollama 兼容 OpenAI 格式，支持 tools）
            if tools:
                create_kwargs["tools"] = tools  # type: ignore
            if tool_choice:
                create_kwargs["tool_choice"] = tool_choice  # type: ignore

            response: ChatCompletion = await self.client.chat.completions.create(**create_kwargs)

            # 提取响应内容
            message = response.choices[0].message
            content = message.content or ""

            # 提取工具调用（如果模型支持）
            tool_calls = None
            if hasattr(message, "tool_calls") and message.tool_calls:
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

            # 提取使用情况（如果可用）
            usage = None
            if hasattr(response, "usage") and response.usage:
                usage = {
                    "prompt_tokens": response.usage.prompt_tokens or 0,
                    "completion_tokens": response.usage.completion_tokens or 0,
                    "total_tokens": response.usage.total_tokens or 0,
                }

            return LLMResponse(
                message=content,
                model=response.model or model,
                done=True,
                tool_calls=tool_calls,
                usage=usage,
            )
        except Exception as e:
            # 详细记录连接错误信息
            error_type = type(e).__name__
            error_message = str(e)
            is_connection_error = any(keyword in error_message.lower() for keyword in [
                "connection", "connect", "timeout", "unreachable", "refused", "failed"
            ]) or "ConnectError" in error_type or "ConnectionError" in error_type
            
            if is_connection_error:
                logger.error(
                    "ollama.chat.connection_error",
                    message="Ollama 连接失败",
                    base_url=self.base_url,
                    model=model,
                    error_type=error_type,
                    error_message=error_message[:200],
                    suggestion="请检查：1) Ollama 服务是否运行 (ollama serve) 2) URL 是否正确 3) 端口是否被占用"
                )
            else:
                logger.error(
                    "ollama.chat.error",
                    message="Ollama 调用失败",
                    base_url=self.base_url,
                    model=model,
                    error_type=error_type,
                    error_message=error_message[:200],
                    exc_info=True
                )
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
            create_kwargs = {
                "model": model,
                "messages": messages,  # type: ignore
                "temperature": temperature,
                "stream": True,
            }
            
            if max_tokens:
                create_kwargs["max_tokens"] = max_tokens
            
            # 如果提供了 tools，传递给 API（Ollama 兼容 OpenAI 格式，支持 tools）
            if tools:
                create_kwargs["tools"] = tools  # type: ignore
            if tool_choice:
                create_kwargs["tool_choice"] = tool_choice  # type: ignore

            # 记录连接信息
            logger.debug(
                "ollama.chat_stream.connecting",
                message="正在连接 Ollama 服务",
                base_url=self.base_url,
                model=model,
                message_count=len(messages)
            )

            stream = await self.client.chat.completions.create(**create_kwargs)

            async for chunk in stream:
                chunk: ChatCompletionChunk
                if not chunk.choices:
                    continue

                delta = chunk.choices[0].delta
                content = delta.content or ""

                # 提取工具调用（如果模型支持）
                tool_calls = None
                if hasattr(delta, "tool_calls") and delta.tool_calls:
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
            # 详细记录连接错误信息
            error_type = type(e).__name__
            error_message = str(e)
            is_connection_error = any(keyword in error_message.lower() for keyword in [
                "connection", "connect", "timeout", "unreachable", "refused", "failed"
            ]) or "ConnectError" in error_type or "ConnectionError" in error_type
            
            if is_connection_error:
                logger.error(
                    "ollama.chat_stream.connection_error",
                    message="Ollama 连接失败",
                    base_url=self.base_url,
                    model=model,
                    error_type=error_type,
                    error_message=error_message[:200],
                    suggestion="请检查：1) Ollama 服务是否运行 (ollama serve) 2) URL 是否正确 3) 端口是否被占用"
                )
            else:
                logger.error(
                    "ollama.chat_stream.error",
                    message="Ollama 流式调用失败",
                    base_url=self.base_url,
                    model=model,
                    error_type=error_type,
                    error_message=error_message[:200],
                    exc_info=True
                )
            raise

    def supports_function_calling(self) -> bool:
        """
        Ollama 是否支持 Function Calling
        
        注意：Ollama 使用 OpenAI 兼容的 API，如果模型支持 tools 能力（如 Qwen2.5），
        则可以通过 API 传递 tools 参数。具体是否支持取决于使用的模型。
        """
        return True

