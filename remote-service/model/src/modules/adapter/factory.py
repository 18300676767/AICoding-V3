"""
LLM 适配器工厂
根据配置创建合适的 LLM 适配器
"""

from typing import Optional

from backend.src.config import get_config
from backend.src.logger import get_logger

from .base import LLMAdapter
from .azure_adapter import AzureOpenAIAdapter
from .dashscope_adapter import DashScopeAdapter
from .ollama_adapter import OllamaAdapter
from .openai_adapter import OpenAIAdapter
from .qwen_adapter import QwenAdapter

logger = get_logger(__name__)


class LLMAdapterFactory:
    """LLM 适配器工厂"""

    @staticmethod
    def create(provider: Optional[str] = None, **kwargs) -> LLMAdapter:
        """
        创建 LLM 适配器

        Args:
            provider: 提供商名称（ollama, openai, azure, qwen, dashscope）
                      如果为 None，则根据配置自动选择
            **kwargs: 额外的配置参数

        Returns:
            LLM 适配器实例
        """
        config = get_config()

        # 如果未指定 provider，根据配置自动选择
        if not provider:
            # 优先级：Ollama > OpenAI > Azure > DashScope > Qwen
            # Ollama 优先，因为它是本地模型，不需要 API key
            # 默认尝试使用 Ollama（如果未配置其他提供商）
            if config.llm.openai_api_key:
                provider = "openai"
            elif config.llm.azure_openai_api_key:
                provider = "azure"
            elif config.llm.dashscope_api_key:
                provider = "dashscope"
            elif config.llm.qwen_api_key:
                provider = "qwen"
            else:
                # 默认使用 Ollama（本地模型，通常可用）
                provider = "ollama"

        provider = provider.lower()

        if provider == "ollama":
            return OllamaAdapter(
                base_url=kwargs.get("base_url") or config.llm.ollama_base_url,
                model=kwargs.get("model") or config.llm.ollama_default_model,
            )
        elif provider == "openai":
            return OpenAIAdapter(
                api_key=kwargs.get("api_key") or config.llm.openai_api_key,
                base_url=kwargs.get("base_url") or config.llm.openai_base_url,
            )
        elif provider == "azure":
            return AzureOpenAIAdapter(
                endpoint=kwargs.get("endpoint") or config.llm.azure_openai_endpoint,
                api_key=kwargs.get("api_key") or config.llm.azure_openai_api_key,
                api_version=kwargs.get("api_version") or config.llm.azure_openai_api_version,
            )
        elif provider == "qwen":
            return QwenAdapter(
                api_key=kwargs.get("api_key") or config.llm.qwen_api_key,
                base_url=kwargs.get("base_url") or config.llm.qwen_base_url,
            )
        elif provider == "dashscope":
            return DashScopeAdapter(
                api_key=kwargs.get("api_key") or config.llm.dashscope_api_key,
                base_url=kwargs.get("base_url") or config.llm.dashscope_base_url,
            )
        else:
            raise ValueError(f"Unsupported LLM provider: {provider}")

    @staticmethod
    def get_default() -> LLMAdapter:
        """
        获取默认 LLM 适配器

        Returns:
            默认 LLM 适配器实例
        """
        return LLMAdapterFactory.create()

