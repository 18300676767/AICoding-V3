"""
文件写入模块
"""

import aiofiles
from pathlib import Path
from typing import Optional, Tuple

from ...config import get_config
from ...logger import get_logger

logger = get_logger(__name__)
config = get_config()


class FileWriter:
    """文件写入器"""
    
    def __init__(self, workspace_root: Optional[Path] = None):
        self.workspace_root = workspace_root or config.get_workspace_root()
    
    def _resolve_path(self, file_path: str) -> Path:
        """解析文件路径"""
        path = Path(file_path)
        if not path.is_absolute():
            path = self.workspace_root / path
        return path.resolve()
    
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
            
            return True, None
        except Exception as e:
            return False, f"路径验证失败: {str(e)}"
    
    async def write_file(self, file_path: str, content: str, encoding: str = "utf-8", create_dirs: bool = True) -> Tuple[bool, Optional[str], Optional[str]]:
        """
        写入文件
        
        Args:
            file_path: 文件路径
            content: 文件内容
            encoding: 文件编码
            create_dirs: 是否创建目录
            
        Returns:
            (是否成功, 错误信息或None, 实际路径)
        """
        try:
            path = self._resolve_path(file_path)
            
            # 验证路径
            valid, error = self._validate_path(path)
            if not valid:
                logger.warning("file.writer.invalid_path", message="无效路径", file_path=file_path, error=error)
                return False, error, None
            
            # 创建目录
            if create_dirs:
                path.parent.mkdir(parents=True, exist_ok=True)
            
            # 写入文件
            async with aiofiles.open(path, "w", encoding=encoding) as f:
                await f.write(content)
            
            logger.info("file.writer.success", message="写入文件成功", file_path=str(path), size=len(content))
            return True, None, str(path)
        
        except Exception as e:
            logger.error("file.writer.error", message="写入文件失败", file_path=file_path, error=str(e), exc_info=True)
            return False, f"写入文件失败: {str(e)}", None
    
    async def append_file(self, file_path: str, content: str, encoding: str = "utf-8") -> Tuple[bool, Optional[str], Optional[str]]:
        """
        追加文件内容
        
        Args:
            file_path: 文件路径
            content: 追加内容
            encoding: 文件编码
            
        Returns:
            (是否成功, 错误信息或None, 实际路径)
        """
        try:
            path = self._resolve_path(file_path)
            
            # 验证路径
            valid, error = self._validate_path(path)
            if not valid:
                return False, error, None
            
            # 追加文件
            async with aiofiles.open(path, "a", encoding=encoding) as f:
                await f.write(content)
            
            logger.info("file.writer.append_success", message="追加文件成功", file_path=str(path), size=len(content))
            return True, None, str(path)
        
        except Exception as e:
            logger.error("file.writer.append_error", message="追加文件失败", file_path=file_path, error=str(e), exc_info=True)
            return False, f"追加文件失败: {str(e)}", None

