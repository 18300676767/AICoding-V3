"""
配置管理模块
"""

import os
from pathlib import Path
from typing import List, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """应用配置"""
    
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )
    
    # 服务配置
    port: int = 3001
    host: str = "0.0.0.0"
    debug: bool = False
    
    # 工作区配置
    workspace_root: Optional[str] = None
    
    # Remote Service 配置
    remote_service_url: str = "http://localhost:8001"
    
    # 日志配置
    log_level: str = "INFO"
    
    # 工具配置
    max_file_size: int = 10 * 1024 * 1024  # 10MB
    max_command_timeout: int = 300  # 5分钟
    
    # 文件监控配置
    watch_directories: Optional[str] = None  # 要监控的目录列表（逗号分隔），如 "src,lib,app"，None 表示监控整个工作区
    watch_recursive: bool = True  # 是否递归监控子目录
    
    def get_workspace_root(self) -> Path:
        """获取工作区根目录"""
        if self.workspace_root:
            return Path(self.workspace_root).resolve()
        # 默认使用当前工作目录
        return Path.cwd()
    
    def get_watch_directories(self, workspace_root: Path) -> list[Path]:
        """
        获取要监控的目录列表
        
        Args:
            workspace_root: 工作区根目录
            
        Returns:
            要监控的目录列表
        """
        if not self.watch_directories:
            # 如果没有配置，返回空列表（表示监控整个工作区）
            return []
        
        # 解析配置的目录列表
        dirs = [d.strip() for d in self.watch_directories.split(",") if d.strip()]
        watch_paths = []
        
        for dir_name in dirs:
            watch_path = workspace_root / dir_name
            if watch_path.exists() and watch_path.is_dir():
                watch_paths.append(watch_path)
            else:
                # 使用标准库 logging 避免循环导入
                import logging
                logging.warning(f"监控目录不存在，将被忽略: {watch_path}")
        
        return watch_paths


# 全局配置实例
_settings: Optional[Settings] = None


def get_config() -> Settings:
    """获取配置实例（单例）"""
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings

