"""
配置模块测试
"""

import os
from pathlib import Path

import pytest

from backend.src.config import AppConfig, get_config


def test_config_load():
    """测试配置加载"""
    from backend.src.config import LLMConfig, RedisConfig

    config = AppConfig.load()
    assert config.app_name == "Remote Service"
    assert config.app_version == "0.1.0"
    assert isinstance(config.llm, LLMConfig)
    assert isinstance(config.redis, RedisConfig)


def test_config_singleton():
    """测试配置单例模式"""
    config1 = get_config()
    config2 = get_config()
    assert config1 is config2


def test_config_env_override(monkeypatch):
    """测试环境变量覆盖"""
    monkeypatch.setenv("APP_NAME", "Test Service")
    monkeypatch.setenv("DEBUG", "true")
    monkeypatch.setenv("LOG_LEVEL", "DEBUG")

    config = AppConfig.load()
    assert config.app_name == "Test Service"
    assert config.debug is True
    assert config.log_level == "DEBUG"


def test_llm_config():
    """测试 LLM 配置"""
    config = AppConfig.load()
    assert config.llm.timeout == 300
    assert config.llm.max_retries == 3
    assert config.llm.temperature == 0.7


def test_redis_config():
    """测试 Redis 配置"""
    config = AppConfig.load()
    assert config.redis.host == "localhost"
    assert config.redis.port == 6379
    assert config.redis.db == 0

