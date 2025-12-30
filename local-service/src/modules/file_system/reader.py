"""
文件读取模块
"""

import aiofiles
from pathlib import Path
from typing import Optional, Tuple

from ...config import get_config
from ...logger import get_logger

logger = get_logger(__name__)
config = get_config()


class FileReader:
    """文件读取器"""
    
    def __init__(self, workspace_root: Optional[Path] = None):
        if workspace_root:
            # 如果提供了 workspace_root（且不为空字符串），使用它
            workspace_root_str = str(workspace_root) if isinstance(workspace_root, Path) else workspace_root
            if workspace_root_str and workspace_root_str.strip():
                self.workspace_root = Path(workspace_root_str).resolve()
            else:
                # 如果 workspace_root 是空字符串，使用配置中的 workspace_root
                root = config.get_workspace_root()
                self.workspace_root = Path(root).resolve()
        else:
            # 否则使用配置中的 workspace_root
            root = config.get_workspace_root()
            # 规范化路径，避免 Windows 路径短名称和完整名称不匹配的问题
            self.workspace_root = Path(root).resolve()
        
        logger.debug(
            "file.reader.initialized",
            message="FileReader 初始化",
            workspace_root=str(self.workspace_root),
        )
    
    def _resolve_path(self, file_path: str) -> Path:
        """
        解析文件路径（支持绝对路径和相对路径）
        
        Args:
            file_path: 文件路径（绝对路径或相对路径）
            
        Returns:
            解析后的绝对路径
        """
        path = Path(file_path)
        if path.is_absolute():
            # 绝对路径：直接使用
            resolved = path.resolve()
            logger.debug(
                "file.reader.resolve.absolute",
                message="解析绝对路径",
                original_path=file_path,
                resolved_path=str(resolved),
                workspace_root=str(self.workspace_root),
            )
            return resolved
        else:
            # 相对路径：相对于 workspace_root
            resolved = (self.workspace_root / path).resolve()
            logger.debug(
                "file.reader.resolve.relative",
                message="解析相对路径",
                original_path=file_path,
                resolved_path=str(resolved),
                workspace_root=str(self.workspace_root),
            )
            return resolved
    
    def _validate_path(self, path: Path) -> Tuple[bool, Optional[str]]:
        """验证路径安全性"""
        try:
            # 确保路径在工作区内
            resolved_path = path.resolve()
            resolved_workspace = self.workspace_root.resolve()
            # 检查路径是否是工作区的子路径
            try:
                # Python 3.9+ 使用 is_relative_to
                if not resolved_path.is_relative_to(resolved_workspace):
                    return False, "路径不在工作区内"
            except AttributeError:
                # Python < 3.9 使用其他方法
                try:
                    resolved_path.relative_to(resolved_workspace)
                except ValueError:
                    return False, "路径不在工作区内"
            
            # 检查文件大小
            if path.exists() and path.is_file():
                size = path.stat().st_size
                if size > config.max_file_size:
                    return False, f"文件大小超过限制: {size} > {config.max_file_size}"
            
            return True, None
        except Exception as e:
            return False, f"路径验证失败: {str(e)}"
    
    async def read_file(self, file_path: str, encoding: str = "utf-8") -> Tuple[bool, Optional[str], Optional[str]]:
        """
        读取文件内容
        
        Args:
            file_path: 文件路径（相对或绝对）
            encoding: 文件编码
            
        Returns:
            (是否成功, 文件内容或错误信息, 实际路径)
        """
        try:
            path = self._resolve_path(file_path)
            
            # 验证路径
            valid, error = self._validate_path(path)
            if not valid:
                logger.warning("file.reader.invalid_path", message="无效路径", file_path=file_path, error=error)
                return False, error, None
            
            # 检查文件是否存在
            if not path.exists():
                logger.warning("file.reader.not_found", message="文件不存在", file_path=file_path)
                return False, f"文件不存在: {file_path}", None
            
            if not path.is_file():
                logger.warning("file.reader.not_file", message="不是文件", file_path=file_path)
                return False, f"不是文件: {file_path}", None
            
            # 读取文件
            async with aiofiles.open(path, "r", encoding=encoding) as f:
                content = await f.read()
            
            logger.info("file.reader.success", message="读取文件成功", file_path=str(path), size=len(content))
            return True, content, str(path)
        
        except UnicodeDecodeError:
            logger.error("file.reader.decode_error", message="文件编码错误", file_path=file_path)
            return False, f"文件编码错误，无法使用 {encoding} 解码", None
        except Exception as e:
            logger.error("file.reader.error", message="读取文件失败", file_path=file_path, error=str(e), exc_info=True)
            return False, f"读取文件失败: {str(e)}", None
    
    async def read_file_lines(self, file_path: str, start_line: int = 1, end_line: Optional[int] = None, encoding: str = "utf-8") -> Tuple[bool, Optional[list[str]], Optional[str]]:
        """
        读取文件指定行
        
        Args:
            file_path: 文件路径
            start_line: 起始行（从1开始）
            end_line: 结束行（包含），None 表示到文件末尾
            encoding: 文件编码
            
        Returns:
            (是否成功, 行列表或错误信息, 实际路径)
        """
        try:
            path = self._resolve_path(file_path)
            
            # 验证路径
            valid, error = self._validate_path(path)
            if not valid:
                return False, error, None
            
            if not path.exists() or not path.is_file():
                return False, f"文件不存在: {file_path}", None
            
            # 读取文件
            async with aiofiles.open(path, "r", encoding=encoding) as f:
                lines = await f.readlines()
            
            # 提取指定行（行号从1开始，索引从0开始）
            start_idx = max(0, start_line - 1)
            end_idx = len(lines) if end_line is None else min(len(lines), end_line)
            
            selected_lines = lines[start_idx:end_idx]
            
            logger.info("file.reader.lines_success", message="读取文件行成功", file_path=str(path), start_line=start_line, end_line=end_line, line_count=len(selected_lines))
            return True, selected_lines, str(path)
        
        except Exception as e:
            logger.error("file.reader.lines_error", message="读取文件行失败", file_path=file_path, error=str(e), exc_info=True)
            return False, f"读取文件行失败: {str(e)}", None

