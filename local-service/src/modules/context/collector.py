"""
上下文采集器
统一的工作区和文件上下文采集
"""

from pathlib import Path
from typing import Any, Dict, List, Optional

from .workspace import WorkspaceContext

from src.modules.file_system.reader import FileReader
from src.logger import get_logger

logger = get_logger(__name__)


class ContextCollector:
    """上下文采集器"""
    
    def __init__(self, workspace_root: Optional[Path] = None):
        # 规范化路径，避免 Windows 路径短名称和完整名称不匹配的问题
        root = Path(workspace_root).resolve() if workspace_root else None
        self.workspace_context = WorkspaceContext(workspace_root=root)
        self.file_reader = FileReader(workspace_root=root)
    
    async def collect_workspace_context(self) -> Dict[str, Any]:
        """
        采集工作区上下文
        
        Returns:
            工作区上下文
        """
        return await self.workspace_context.collect()
    
    async def collect_file_context(
        self,
        file_paths: List[str],
        max_lines: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        采集文件上下文
        
        Args:
            file_paths: 文件路径列表
            max_lines: 每个文件最大行数（可选）
            
        Returns:
            文件上下文
        """
        file_contexts = []
        
        for file_path in file_paths:
            try:
                # 读取文件
                if max_lines:
                    success, lines, actual_path = await self.file_reader.read_file_lines(
                        file_path,
                        start_line=1,
                        end_line=max_lines,
                    )
                    if success and lines:
                        content = "".join(lines)
                    else:
                        success, content, actual_path = await self.file_reader.read_file(file_path)
                else:
                    success, content, actual_path = await self.file_reader.read_file(file_path)
                
                if success:
                    file_contexts.append({
                        "path": actual_path or file_path,
                        "content": content,
                        "size": len(content),
                    })
                else:
                    logger.warning("context.collector.file_error", message="读取文件失败", file_path=file_path, error=content)
            except Exception as e:
                logger.error("context.collector.file_exception", message="采集文件上下文失败", file_path=file_path, error=str(e), exc_info=True)
        
        return {
            "files": file_contexts,
            "file_count": len(file_contexts),
        }
    
    async def collect_full_context(
        self,
        file_paths: Optional[List[str]] = None,
        include_workspace: bool = True,
        max_file_lines: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        采集完整上下文（工作区 + 文件）
        
        Args:
            file_paths: 文件路径列表（可选）
            include_workspace: 是否包含工作区上下文
            max_file_lines: 每个文件最大行数
            
        Returns:
            完整上下文
        """
        context = {}
        
        if include_workspace:
            context["workspace"] = await self.collect_workspace_context()
        
        if file_paths:
            context["files"] = await self.collect_file_context(file_paths, max_file_lines)
        
        logger.info("context.collector.full_collected", message="完整上下文已采集", workspace=include_workspace, file_count=len(file_paths) if file_paths else 0)
        return context

