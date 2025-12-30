"""
文件系统监控服务
使用操作系统级别的文件监控（watchdog）
"""

import asyncio
from pathlib import Path
from typing import Callable, Optional, Set

from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler, FileSystemEvent, FileCreatedEvent, FileModifiedEvent, FileDeletedEvent

from ...config import get_config
from ...logger import get_logger

logger = get_logger(__name__)
config = get_config()


class FileChangeHandler(FileSystemEventHandler):
    """文件变化处理器"""
    
    def __init__(
        self,
        callback: Callable[[str, str], None],
        ignore_patterns: Optional[Set[str]] = None,
        watch_paths: Optional[Set[str]] = None,
    ):
        """
        初始化文件变化处理器
        
        Args:
            callback: 文件变化回调函数 (file_path, change_type) -> None
            ignore_patterns: 忽略的文件模式集合
            watch_paths: 要监控的路径集合（如果指定，只监控这些路径下的文件）
        """
        self.callback = callback
        self.ignore_patterns = ignore_patterns or set()
        self.watch_paths = watch_paths or set()
    
    def _should_ignore(self, file_path: str) -> bool:
        """检查文件是否应该被忽略"""
        import re
        
        # 如果指定了监控路径，检查文件是否在监控路径下
        if self.watch_paths:
            file_path_resolved = str(Path(file_path).resolve())
            is_in_watch_path = any(
                file_path_resolved.startswith(watch_path) for watch_path in self.watch_paths
            )
            if not is_in_watch_path:
                return True  # 不在监控路径下，忽略
        
        # 检查忽略模式
        for pattern in self.ignore_patterns:
            if re.search(pattern, file_path):
                return True
        return False
    
    def on_created(self, event: FileSystemEvent):
        """文件创建事件"""
        if event.is_directory:
            return
        
        file_path = event.src_path
        if self._should_ignore(file_path):
            return
        
        logger.debug("file_watcher.created", message="文件创建", file_path=file_path)
        self.callback(file_path, "created")
    
    def on_modified(self, event: FileSystemEvent):
        """文件修改事件"""
        if event.is_directory:
            return
        
        file_path = event.src_path
        if self._should_ignore(file_path):
            return
        
        logger.debug("file_watcher.modified", message="文件修改", file_path=file_path)
        self.callback(file_path, "modified")
    
    def on_deleted(self, event: FileSystemEvent):
        """文件删除事件"""
        if event.is_directory:
            return
        
        file_path = event.src_path
        if self._should_ignore(file_path):
            return
        
        logger.debug("file_watcher.deleted", message="文件删除", file_path=file_path)
        self.callback(file_path, "deleted")


class FileWatcherService:
    """文件系统监控服务"""
    
    def __init__(self, workspace_root: Optional[Path] = None, watch_directories: Optional[list[Path]] = None):
        """
        初始化文件监控服务
        
        Args:
            workspace_root: 工作区根目录
            watch_directories: 要监控的目录列表，None 表示监控整个工作区
        """
        self.workspace_root = workspace_root or Path(config.get_workspace_root())
        self.watch_directories = watch_directories or []
        self.observer: Optional[Observer] = None
        self.is_running = False
        self.callback: Optional[Callable[[str, str], None]] = None
        
        # 默认忽略模式
        self.ignore_patterns = {
            r'\.git',
            r'node_modules',
            r'__pycache__',
            r'\.pytest_cache',
            r'\.venv',
            r'venv',
            r'\.vscode',
            r'\.idea',
            r'\.vs',
            r'dist',
            r'build',
            r'\.next',
            r'\.nuxt',
            r'target',
            r'bin',
            r'obj',
            r'\.log$',
            r'\.tmp$',
            r'\.cache$',
        }
        
        # 如果指定了监控目录，添加额外的过滤逻辑
        if self.watch_directories:
            # 只监控指定目录下的文件
            self._watch_paths_str = {str(p.resolve()) for p in self.watch_directories}
    
    def set_callback(self, callback: Callable[[str, str], None]):
        """
        设置文件变化回调函数
        
        Args:
            callback: 回调函数 (file_path, change_type) -> None
        """
        self.callback = callback
    
    def add_ignore_pattern(self, pattern: str):
        """添加忽略模式"""
        self.ignore_patterns.add(pattern)
    
    async def start(self):
        """启动文件监控"""
        if self.is_running:
            logger.warning("file_watcher.already_running", message="文件监控已在运行")
            return
        
        if not self.workspace_root.exists():
            raise ValueError(f"工作区根目录不存在: {self.workspace_root}")
        
        if not self.callback:
            raise ValueError("未设置文件变化回调函数")
        
        # 创建观察者
        self.observer = Observer()
        
        # 创建事件处理器
        handler = FileChangeHandler(
            self.callback,
            self.ignore_patterns,
            self._watch_paths_str if hasattr(self, '_watch_paths_str') else None,
        )
        
        # 确定要监控的目录
        if self.watch_directories:
            # 监控指定的目录
            for watch_dir in self.watch_directories:
                if watch_dir.exists() and watch_dir.is_dir():
                    self.observer.schedule(handler, str(watch_dir), recursive=config.watch_recursive)
                    logger.debug("file_watcher.scheduled", message="已添加监控目录", directory=str(watch_dir))
                else:
                    logger.warning("file_watcher.directory_not_found", message="监控目录不存在", directory=str(watch_dir))
            
            logger.info(
                "file_watcher.started",
                message="文件监控已启动（指定目录模式）",
                workspace_root=str(self.workspace_root),
                watch_directories=[str(d) for d in self.watch_directories],
                watch_count=len(self.watch_directories),
            )
        else:
            # 监控整个工作区
            self.observer.schedule(handler, str(self.workspace_root), recursive=True)
            logger.info(
                "file_watcher.started",
                message="文件监控已启动（全工作区模式）",
                workspace_root=str(self.workspace_root),
            )
        
        self.observer.start()
        self.is_running = True
    
    async def stop(self):
        """停止文件监控"""
        if not self.is_running or not self.observer:
            return
        
        self.observer.stop()
        self.observer.join(timeout=5)
        self.observer = None
        self.is_running = False
        
        logger.info("file_watcher.stopped", message="文件监控已停止")
    
    def is_active(self) -> bool:
        """检查监控是否在运行"""
        return self.is_running and self.observer is not None and self.observer.is_alive()

