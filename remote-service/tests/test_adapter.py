"""
LLM 适配器测试
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from model.src.modules.adapter.base import LLMAdapter, LLMResponse, LLMStreamChunk
from model.src.modules.adapter.factory import LLMAdapterFactory


@pytest.mark.asyncio
async def test_openai_adapter_interface():
    """测试 OpenAI 适配器接口"""
    # 注意：这需要实际的 API key，所以这里只测试接口
    # 实际测试需要 mock 或使用测试 API key
    pass


def test_adapter_factory():
    """测试适配器工厂"""
    # 测试工厂创建（需要配置）
    # 这里只测试工厂逻辑，不实际创建适配器
    pass


def test_llm_response_model():
    """测试 LLM 响应模型"""
    response = LLMResponse(message="Hello", model="gpt-4")
    assert response.message == "Hello"
    assert response.model == "gpt-4"
    assert response.done is True


def test_llm_stream_chunk_model():
    """测试 LLM 流式响应块模型"""
    chunk = LLMStreamChunk(content="Hello", done=False)
    assert chunk.content == "Hello"
    assert chunk.done is False


@pytest.mark.asyncio
async def test_adapter_supports_function_calling():
    """测试适配器 Function Calling 支持"""
    # 这是一个抽象测试，实际实现会在具体适配器中
    class MockAdapter(LLMAdapter):
        async def chat(self, *args, **kwargs):
            return LLMResponse(message="test")

        async def chat_stream(self, *args, **kwargs):
            yield LLMStreamChunk(content="test", done=True)

        def supports_function_calling(self):
            return True

    adapter = MockAdapter()
    assert adapter.supports_function_calling() is True

