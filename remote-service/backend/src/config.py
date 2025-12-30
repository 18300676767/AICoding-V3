"""
配置管理模块
负责加载和管理应用配置
"""

import os
from pathlib import Path
from typing import Optional

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class LLMConfig(BaseSettings):
    """LLM 配置"""

    model_config = SettingsConfigDict(env_prefix="LLM_")

    # OpenAI
    openai_api_key: Optional[str] = None
    openai_base_url: Optional[str] = None
    openai_default_model: str = "gpt-4"
    
    # Embedding Model (for vector generation)
    embedding_provider: str = "openai"  # openai, local
    embedding_model: str = "text-embedding-3-small"  # OpenAI embedding model

    # Azure OpenAI
    azure_openai_endpoint: Optional[str] = None
    azure_openai_api_key: Optional[str] = None
    azure_openai_api_version: str = "2024-02-15-preview"

    # Qwen
    qwen_api_key: Optional[str] = None
    qwen_base_url: Optional[str] = None

    # 阿里灵积
    dashscope_api_key: Optional[str] = None
    dashscope_base_url: str = "https://dashscope.aliyuncs.com/api/v1"

    # Ollama（本地模型）
    ollama_base_url: Optional[str] = None  # 默认: http://127.0.0.1:11434/v1
    ollama_default_model: str = "qwen2.5:7b"  # 默认模型

    # 通用配置
    timeout: int = 300
    max_retries: int = 3
    temperature: float = 0.7
    max_tokens: Optional[int] = None


class RedisConfig(BaseSettings):
    """Redis 配置"""

    model_config = SettingsConfigDict(env_prefix="REDIS_")

    host: str = "localhost"
    port: int = 6379
    db: int = 0
    password: Optional[str] = None
    max_connections: int = 10
    decode_responses: bool = True


class GraphDBConfig(BaseSettings):
    """图数据库配置"""

    model_config = SettingsConfigDict(env_prefix="GRAPHDB_")

    provider: str = "neo4j"  # neo4j, arangodb
    uri: str = "bolt://localhost:7687"
    user: str = "neo4j"
    password: str = "password"
    database: str = "neo4j"


class VectorDBConfig(BaseSettings):
    """向量数据库配置"""

    model_config = SettingsConfigDict(env_prefix="VECTOR_")

    # ChromaDB
    chromadb_path: str = "./chroma_db"
    chromadb_collection: str = "code_embeddings"

    # Milvus
    milvus_host: Optional[str] = None
    milvus_port: int = 19530
    milvus_collection: str = "code_embeddings"


class AppConfig(BaseSettings):
    """应用配置"""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        env_prefix="",  # 不使用前缀，直接读取环境变量
    )

    # 应用基础配置
    app_name: str = "Remote Service"
    app_version: str = "0.1.0"
    debug: bool = False
    log_level: str = "INFO"

    # 服务器配置
    host: str = "0.0.0.0"
    port: int = 8001
    workers: int = 1

    # CORS 配置
    cors_origins: list[str] = Field(default_factory=lambda: ["*"])
    cors_allow_credentials: bool = True
    cors_allow_methods: list[str] = Field(default_factory=lambda: ["*"])
    cors_allow_headers: list[str] = Field(default_factory=lambda: ["*"])

    # LLM 配置
    llm: LLMConfig = Field(default_factory=lambda: LLMConfig())

    # Redis 配置
    redis: RedisConfig = Field(default_factory=lambda: RedisConfig())

    # 图数据库配置
    graph_db: GraphDBConfig = Field(default_factory=lambda: GraphDBConfig())

    # 向量数据库配置
    vector_db: VectorDBConfig = Field(default_factory=lambda: VectorDBConfig())

    # 提示词配置
    prompts_path: Path = Path(__file__).parent.parent.parent / "prompts" / "prompts.yaml"
    
    # 提示词工程配置（新系统）
    use_scenario_prompts: bool = Field(
        default=True,
        description="是否使用场景化提示词（将长提示词拆分为场景化工具，降低单次LLM调用的提示词长度）"
    )
    # 提示词工程系统版本（V3为最新版本，基于能力模型架构）
    use_prompt_engineering_v3: bool = Field(
        default=True,
        description="是否使用V3提示词工程系统（基于能力模型架构，统一任务链，真正使用能力模型动态组合提示词）"
    )
    use_prompt_engineering_v4: bool = Field(
        default=False,  # 暂时不启用V4版本
        description="是否使用V4提示词工程系统（暂时不启用，V3已实现能力模型）"
    )
    
    # 保留V2配置以兼容（已废弃，将在V3稳定后移除）
    use_prompt_engineering_v2: bool = Field(
        default=True,  # 默认启用V2系统
        description="是否使用新的JSON提示词工程系统（V2），False则使用旧的YAML模块化系统"
    )
    
    # 上帝规则验证配置
    enable_golden_rules_validation: bool = Field(
        default=True,
        description="是否启用上帝规则验证（检测AI回复是否违反上帝规则）"
    )
    
    golden_rules_validation_mode: str = Field(
        default="log",  # "log": 仅记录日志, "filter": 过滤违反内容, "warn": 添加警告消息
        description="上帝规则验证模式：log（仅记录）、filter（过滤）、warn（警告）"
    )

    @classmethod
    def load(cls) -> "AppConfig":
        """加载配置"""
        return cls()


# 全局配置实例
_config: Optional[AppConfig] = None


def get_config() -> AppConfig:
    """获取配置实例（单例模式）"""
    global _config
    if _config is None:
        _config = AppConfig.load()
    return _config

