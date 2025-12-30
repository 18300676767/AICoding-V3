"""
文件监控管理器
管理文件监控服务，处理文件变化并触发 AST 解析
"""

import asyncio
from pathlib import Path
from typing import Optional, Tuple

from ...config import get_config
from ...logger import get_logger
from ...modules.ast_parser.service import ASTParserService
from ...modules.communication.http.client import get_remote_client
from .service import FileWatcherService

logger = get_logger(__name__)
config = get_config()


class FileWatcherManager:
    """文件监控管理器"""
    
    def __init__(self, workspace_root: Optional[Path] = None):
        """
        初始化文件监控管理器
        
        Args:
            workspace_root: 工作区根目录
        """
        self.workspace_root = workspace_root or Path(config.get_workspace_root())
        self.watcher_service: Optional[FileWatcherService] = None
        self.ast_service: Optional[ASTParserService] = None
        self.debounce_tasks: dict[str, asyncio.Task] = {}
        self.debounce_delay = 0.5  # 防抖延迟（秒）
        
        # 文件变化事件队列（用于跨线程通信）
        self.file_change_queue: asyncio.Queue[Tuple[str, str]] = asyncio.Queue()
        self.queue_consumer_task: Optional[asyncio.Task] = None
        
        # 获取要监控的目录列表
        self.watch_directories = config.get_watch_directories(self.workspace_root)
    
    async def start(self):
        """启动文件监控"""
        try:
            # 创建文件监控服务（传入要监控的目录列表）
            self.watcher_service = FileWatcherService(
                self.workspace_root,
                watch_directories=self.watch_directories if self.watch_directories else None,
            )
            
            # 设置回调函数（在 watchdog 线程中调用，需要放入队列）
            self.watcher_service.set_callback(self._handle_file_change)
            
            # 创建 AST 解析服务
            self.ast_service = ASTParserService(self.workspace_root)
            
            # 启动队列消费者任务（在主事件循环中运行）
            self.queue_consumer_task = asyncio.create_task(self._consume_file_change_queue())
            
            # 启动监控
            await self.watcher_service.start()
            
            logger.info(
                "file_watcher.manager.started",
                message="文件监控管理器已启动",
                workspace_root=str(self.workspace_root),
                watch_mode="指定目录" if self.watch_directories else "全工作区",
                watch_directories=[str(d) for d in self.watch_directories] if self.watch_directories else None,
            )
            
        except Exception as e:
            logger.error("file_watcher.manager.start_error", message=str(e), exc_info=True)
            raise
    
    async def stop(self):
        """停止文件监控"""
        try:
            if self.watcher_service:
                await self.watcher_service.stop()
            
            # 停止队列消费者
            if self.queue_consumer_task:
                self.queue_consumer_task.cancel()
                try:
                    await self.queue_consumer_task
                except asyncio.CancelledError:
                    pass
            
            # 取消所有防抖任务
            for task in self.debounce_tasks.values():
                task.cancel()
            self.debounce_tasks.clear()
            
            logger.info("file_watcher.manager.stopped", message="文件监控管理器已停止")
            
        except Exception as e:
            logger.error("file_watcher.manager.stop_error", message=str(e), exc_info=True)
    
    def _handle_file_change(self, file_path: str, change_type: str):
        """
        处理文件变化（在 watchdog 线程中调用，将事件放入队列）
        
        Args:
            file_path: 文件路径
            change_type: 变化类型（created, modified, deleted）
        """
        # 将事件放入队列（线程安全）
        try:
            # 使用 put_nowait 避免阻塞 watchdog 线程
            self.file_change_queue.put_nowait((file_path, change_type))
        except asyncio.QueueFull:
            logger.warning(
                "file_watcher.manager.queue_full",
                message="文件变化队列已满，丢弃事件",
                file_path=file_path,
                change_type=change_type,
            )
    
    async def _consume_file_change_queue(self):
        """消费文件变化队列（在主事件循环中运行）"""
        while True:
            try:
                # 从队列中获取事件（异步等待）
                file_path, change_type = await self.file_change_queue.get()
                
                # 处理文件变化（防抖处理）
                await self._handle_file_change_async(file_path, change_type)
                
            except asyncio.CancelledError:
                logger.debug("file_watcher.manager.queue_consumer_cancelled", message="队列消费者已取消")
                break
            except Exception as e:
                logger.error(
                    "file_watcher.manager.queue_consumer_error",
                    message="队列消费者错误",
                    error=str(e),
                    exc_info=True,
                )
    
    async def _handle_file_change_async(self, file_path: str, change_type: str):
        """
        处理文件变化（防抖处理，在主事件循环中运行）
        
        Args:
            file_path: 文件路径
            change_type: 变化类型（created, modified, deleted）
        """
        # 取消之前的防抖任务
        if file_path in self.debounce_tasks:
            self.debounce_tasks[file_path].cancel()
        
        # 创建新的防抖任务
        task = asyncio.create_task(self._debounced_process_file_change(file_path, change_type))
        self.debounce_tasks[file_path] = task
    
    async def _debounced_process_file_change(self, file_path: str, change_type: str):
        """防抖处理文件变化"""
        try:
            # 等待防抖延迟
            await asyncio.sleep(self.debounce_delay)
            
            # 处理文件变化
            await self._process_file_change(file_path, change_type)
            
        except asyncio.CancelledError:
            # 任务被取消（防抖）
            pass
        except Exception as e:
            logger.error("file_watcher.manager.process_error", message="处理文件变化失败", file_path=file_path, error=str(e), exc_info=True)
        finally:
            # 清理任务引用
            if file_path in self.debounce_tasks:
                del self.debounce_tasks[file_path]
    
    async def _process_file_change(self, file_path: str, change_type: str):
        """
        处理文件变化
        
        Args:
            file_path: 文件路径
            change_type: 变化类型
        """
        file_path_obj = Path(file_path)
        
        logger.info("file_watcher.manager.processing", message="处理文件变化", file_path=file_path, change_type=change_type)
        
        if change_type == "deleted":
            # 文件删除：通知 remote-service 删除 AST 节点
            await self._handle_file_deleted(file_path)
        elif change_type in ["created", "modified"]:
            # 文件创建/修改：解析 AST 并上传
            await self._handle_file_changed(file_path_obj)
    
    async def _handle_file_changed(self, file_path: Path):
        """处理文件创建/修改"""
        try:
            if not file_path.exists():
                logger.warning("file_watcher.manager.file_not_found", message="文件不存在", file_path=str(file_path))
                return
            
            logger.debug("file_watcher.manager.parsing", message="开始解析文件 AST", file_path=str(file_path))
            # 解析 AST
            result = self.ast_service.parse_file(file_path)
            
            if result:
                logger.debug("file_watcher.manager.uploading", message="开始上传 AST 数据", file_path=str(file_path))
                # 上传到 remote-service（异步，不阻塞）
                try:
                    remote_client = get_remote_client()
                    ast_data = {
                        "workspace_root": str(self.workspace_root),
                        "total_files": 1,
                        "parsed_files": 1,
                        "files": [result],
                    }
                    # 使用 create_task 异步执行，避免阻塞文件监控
                    import asyncio
                    asyncio.create_task(remote_client.upload_ast_data(ast_data))
                    logger.info(
                        "file_watcher.manager.uploaded",
                        message="AST 数据已上传",
                        file_path=str(file_path),
                        node_count=len(result.get("ast", {}).get("children", [])) + 1,
                        relationship_count=sum(len(rels) for rels in result.get("relationships", {}).values()),
                    )
                except Exception as e:
                    logger.error(
                        "file_watcher.manager.upload_error",
                        message="AST 数据上传失败",
                        file_path=str(file_path),
                        error=str(e),
                        exc_info=True,
                    )
            else:
                logger.warning("file_watcher.manager.parse_failed", message="AST 解析失败", file_path=str(file_path))
                
        except Exception as e:
            logger.error("file_watcher.manager.handle_error", message="处理文件变化失败", file_path=str(file_path), error=str(e), exc_info=True)
    
    async def _handle_file_deleted(self, file_path: str):
        """处理文件删除"""
        try:
            logger.info("file_watcher.manager.deleting", message="开始删除文件 AST 数据", file_path=file_path)
            # 通知 remote-service 删除 AST 节点
            remote_client = get_remote_client()
            result = await remote_client.delete_ast_data(file_path, str(self.workspace_root))
            logger.info(
                "file_watcher.manager.deleted",
                message="文件 AST 数据已删除",
                file_path=file_path,
                workspace_root=str(self.workspace_root),
                result=result,
            )
            
        except Exception as e:
            logger.error(
                "file_watcher.manager.delete_error",
                message="处理文件删除失败",
                file_path=file_path,
                workspace_root=str(self.workspace_root),
                error=str(e),
                exc_info=True,
            )

