"""
LLM 适配器模块（M03）
支持多种 LLM API 的适配器
"""

from .base import LLMAdapter, LLMResponse, LLMStreamChunk
from .openai_adapter import OpenAIAdapter
from .azure_adapter import AzureOpenAIAdapter
from .qwen_adapter import QwenAdapter
from .dashscope_adapter import DashScopeAdapter
from .ollama_adapter import OllamaAdapter
from .factory import LLMAdapterFactory

__all__ = [
    "LLMAdapter",
    "LLMResponse",
    "LLMStreamChunk",
    "OpenAIAdapter",
    "AzureOpenAIAdapter",
    "QwenAdapter",
    "DashScopeAdapter",
    "OllamaAdapter",
    "LLMAdapterFactory",
]

