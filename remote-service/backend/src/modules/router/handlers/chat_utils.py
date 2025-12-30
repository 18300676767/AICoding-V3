"""
聊天处理器工具函数
"""

from backend.src.logger import get_logger
from model.src.modules.adapter.ollama_adapter import OllamaAdapter

logger = get_logger(__name__)


def normalize_model_for_adapter(adapter, requested_model: str | None) -> str | None:
    """
    规范化模型名称，确保与适配器匹配
    
    Args:
        adapter: LLM 适配器实例
        requested_model: 请求的模型名称
        
    Returns:
        规范化后的模型名称，如果为 None 则使用适配器的默认模型
    """
    if requested_model is None:
        return None
    
    # 如果适配器是 Ollama，但请求的模型是 OpenAI 模型，则使用适配器的默认模型
    if isinstance(adapter, OllamaAdapter):
        # OpenAI 模型通常以 "gpt-" 开头
        if requested_model.startswith("gpt-"):
            logger.warn(
                "model.mismatch",
                message=f"请求的模型 {requested_model} 不匹配 Ollama 适配器，使用默认模型",
                requested_model=requested_model,
            )
            return None  # 返回 None 让适配器使用默认模型
    
    return requested_model

