"""
配置模块测试
"""

import pytest
import os
from pathlib import Path
from src.config import Settings, get_config


def test_settings_default_values():
    """测试默认配置值"""
    settings = Settings()
    
    assert settings.port == 3001
    assert settings.host == "0.0.0.0"
    assert settings.debug is False
    assert settings.remote_service_url == "http://localhost:8001"
    assert settings.log_level == "INFO"
    assert settings.max_file_size == 10 * 1024 * 1024
    assert settings.max_command_timeout == 300


def test_settings_custom_values():
    """测试自定义配置值"""
    settings = Settings(
        port=8080,
        host="127.0.0.1",
        debug=True,
        log_level="DEBUG",
    )
    
    assert settings.port == 8080
    assert settings.host == "127.0.0.1"
    assert settings.debug is True
    assert settings.log_level == "DEBUG"


def test_get_workspace_root_with_path():
    """测试获取工作区根目录（指定路径）"""
    test_path = Path("/tmp/test_workspace")
    settings = Settings(workspace_root=str(test_path))
    
    workspace = settings.get_workspace_root()
    
    assert workspace == test_path.resolve()


def test_get_workspace_root_default():
    """测试获取工作区根目录（默认）"""
    settings = Settings(workspace_root=None)
    
    workspace = settings.get_workspace_root()
    
    assert workspace == Path.cwd()


def test_get_config_singleton():
    """测试配置单例"""
    config1 = get_config()
    config2 = get_config()
    
    assert config1 is config2


def test_settings_from_env(monkeypatch):
    """测试从环境变量读取配置"""
    monkeypatch.setenv("PORT", "9000")
    monkeypatch.setenv("HOST", "localhost")
    monkeypatch.setenv("DEBUG", "true")
    
    settings = Settings()
    
    assert settings.port == 9000
    assert settings.host == "localhost"
    assert settings.debug is True

