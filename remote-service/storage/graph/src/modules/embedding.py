"""
向量嵌入生成模块
支持多种嵌入模型（OpenAI、本地模型等）
"""

from typing import Any, List, Optional

from backend.src.config import get_config
from backend.src.logger import get_logger

logger = get_logger(__name__)


class EmbeddingGenerator:
    """向量嵌入生成器"""
    
    def __init__(self):
        """初始化嵌入生成器"""
        self._embedding_model = None
        self._model_name = None
        self._dimensions = None
        self._initialize_embedding_model()
    
    def _initialize_embedding_model(self) -> None:
        """初始化嵌入模型"""
        config = get_config()
        
        # 优先使用配置中的嵌入模型
        embedding_provider = getattr(config, "embedding_provider", "openai")
        embedding_model = getattr(config, "embedding_model", "text-embedding-3-small")
        
        if embedding_provider == "openai":
            try:
                from openai import OpenAI
                self._client = OpenAI(api_key=getattr(config, "openai_api_key", None))
                self._model_name = embedding_model
                self._dimensions = 1536 if "3-small" in embedding_model else 3072
                logger.info(
                    "embedding.generator.initialized",
                    message="使用 OpenAI 嵌入模型",
                    model=embedding_model,
                    dimensions=self._dimensions,
                )
            except ImportError:
                logger.warning("embedding.generator.openai_not_available", message="OpenAI 库未安装，将使用备用方案")
                self._use_fallback()
            except Exception as e:
                logger.warning("embedding.generator.openai_init_failed", message=f"OpenAI 初始化失败: {str(e)}")
                self._use_fallback()
        else:
            self._use_fallback()
    
    def _use_fallback(self) -> None:
        """使用备用嵌入方案（简单的哈希向量）"""
        self._model_name = "fallback-hash"
        self._dimensions = 1536
        logger.info(
            "embedding.generator.fallback",
            message="使用备用嵌入方案（哈希向量）",
            dimensions=self._dimensions,
        )
    
    async def generate_embedding(self, text: str) -> List[float]:
        """
        生成文本的向量嵌入
        
        Args:
            text: 输入文本
            
        Returns:
            向量嵌入列表
        """
        if not text or not text.strip():
            # 返回零向量
            return [0.0] * self._dimensions
        
        try:
            if hasattr(self, "_client") and self._client:
                # 使用 OpenAI 生成嵌入
                response = self._client.embeddings.create(
                    model=self._model_name,
                    input=text,
                )
                embedding = response.data[0].embedding
                logger.debug(
                    "embedding.generated",
                    message="生成向量嵌入",
                    model=self._model_name,
                    text_length=len(text),
                    embedding_dimensions=len(embedding),
                )
                return embedding
            else:
                # 使用备用方案：简单的哈希向量
                return self._generate_hash_embedding(text)
        except Exception as e:
            logger.error(
                "embedding.generation.error",
                message=f"生成向量嵌入失败: {str(e)}",
                model=self._model_name,
                exc_info=True,
            )
            # 返回零向量作为降级
            return [0.0] * self._dimensions
    
    def _generate_hash_embedding(self, text: str) -> List[float]:
        """
        使用哈希生成简单的向量嵌入（备用方案）
        
        Args:
            text: 输入文本
            
        Returns:
            向量嵌入列表
        """
        import hashlib
        
        # 使用 SHA256 哈希生成固定长度的向量
        hash_obj = hashlib.sha256(text.encode("utf-8"))
        hash_bytes = hash_obj.digest()
        
        # 将哈希字节转换为浮点数向量
        embedding = []
        for i in range(0, min(len(hash_bytes), self._dimensions)):
            # 将字节转换为 -1 到 1 之间的浮点数
            embedding.append((hash_bytes[i] / 255.0) * 2 - 1)
        
        # 如果维度不够，用零填充
        while len(embedding) < self._dimensions:
            embedding.append(0.0)
        
        return embedding[:self._dimensions]
    
    async def generate_embeddings_batch(self, texts: List[str]) -> List[List[float]]:
        """
        批量生成向量嵌入
        
        Args:
            texts: 文本列表
            
        Returns:
            向量嵌入列表
        """
        if not texts:
            return []
        
        try:
            if hasattr(self, "_client") and self._client:
                # 使用 OpenAI 批量生成嵌入
                response = self._client.embeddings.create(
                    model=self._model_name,
                    input=texts,
                )
                embeddings = [item.embedding for item in response.data]
                logger.debug(
                    "embedding.batch.generated",
                    message="批量生成向量嵌入",
                    model=self._model_name,
                    batch_size=len(texts),
                    embedding_dimensions=len(embeddings[0]) if embeddings else 0,
                )
                return embeddings
            else:
                # 使用备用方案逐个生成
                return [await self.generate_embedding(text) for text in texts]
        except Exception as e:
            logger.error(
                "embedding.batch.generation.error",
                message=f"批量生成向量嵌入失败: {str(e)}",
                model=self._model_name,
                exc_info=True,
            )
            # 返回零向量作为降级
            return [[0.0] * self._dimensions for _ in texts]
    
    @property
    def dimensions(self) -> int:
        """获取向量维度"""
        return self._dimensions
    
    @property
    def model_name(self) -> str:
        """获取模型名称"""
        return self._model_name


# 全局嵌入生成器实例
_embedding_generator: Optional[EmbeddingGenerator] = None


def get_embedding_generator() -> EmbeddingGenerator:
    """获取嵌入生成器实例（单例）"""
    global _embedding_generator
    if _embedding_generator is None:
        _embedding_generator = EmbeddingGenerator()
    return _embedding_generator

