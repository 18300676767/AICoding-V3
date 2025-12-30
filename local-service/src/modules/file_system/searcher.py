"""
代码搜索模块
"""

import re
from pathlib import Path
from typing import List, Optional, Tuple

from ...config import get_config
from ...logger import get_logger

logger = get_logger(__name__)
config = get_config()


class CodeSearcher:
    """代码搜索器"""
    
    def __init__(self, workspace_root: Optional[Path] = None):
        root = workspace_root or config.get_workspace_root()
        # 规范化路径，避免 Windows 路径短名称和完整名称不匹配的问题
        self.workspace_root = Path(root).resolve()
    
    def _resolve_path(self, search_path: str) -> Path:
        """解析搜索路径"""
        path = Path(search_path)
        if not path.is_absolute():
            path = self.workspace_root / path
        return path.resolve()
    
    async def search_in_file(
        self,
        file_path: str,
        pattern: str,
        case_sensitive: bool = False,
        use_regex: bool = False,
    ) -> Tuple[bool, Optional[List[dict]], Optional[str]]:
        """
        在文件中搜索
        
        Args:
            file_path: 文件路径
            pattern: 搜索模式
            case_sensitive: 是否区分大小写
            use_regex: 是否使用正则表达式
            
        Returns:
            (是否成功, 匹配结果列表或错误信息, 实际路径)
        """
        try:
            from .reader import FileReader
            
            reader = FileReader(self.workspace_root)
            success, content, actual_path = await reader.read_file(file_path)
            
            if not success:
                return False, content, None
            
            if actual_path is None:
                return False, "无法获取文件路径", None
            
            # 搜索
            matches = []
            lines = content.split("\n")
            
            flags = 0 if case_sensitive else re.IGNORECASE
            search_pattern = pattern if use_regex else re.escape(pattern)
            
            try:
                regex = re.compile(search_pattern, flags)
            except re.error as e:
                return False, f"正则表达式错误: {str(e)}", None
            
            for line_num, line in enumerate(lines, start=1):
                for match in regex.finditer(line):
                    matches.append({
                        "line": line_num,
                        "column": match.start() + 1,
                        "text": match.group(),
                        "context": line.strip(),
                    })
            
            logger.info("file.searcher.file_success", message="文件搜索成功", file_path=actual_path, pattern=pattern, match_count=len(matches))
            return True, matches, actual_path
        
        except Exception as e:
            logger.error("file.searcher.file_error", message="文件搜索失败", file_path=file_path, error=str(e), exc_info=True)
            return False, f"文件搜索失败: {str(e)}", None
    
    async def search_in_directory(
        self,
        directory: str,
        pattern: str,
        file_pattern: Optional[str] = None,
        case_sensitive: bool = False,
        use_regex: bool = False,
        max_results: int = 100,
    ) -> Tuple[bool, Optional[List[dict]], Optional[str]]:
        """
        在目录中搜索
        
        Args:
            directory: 目录路径
            pattern: 搜索模式
            file_pattern: 文件模式（如 "*.py"）
            case_sensitive: 是否区分大小写
            use_regex: 是否使用正则表达式
            max_results: 最大结果数
            
        Returns:
            (是否成功, 匹配结果列表或错误信息, 实际路径)
        """
        try:
            dir_path = self._resolve_path(directory)
            
            if not dir_path.exists() or not dir_path.is_dir():
                return False, f"目录不存在: {directory}", None
            
            # 收集文件
            files = []
            if file_pattern:
                files = list(dir_path.rglob(file_pattern))
            else:
                files = [f for f in dir_path.rglob("*") if f.is_file()]
            
            # 搜索
            all_matches = []
            flags = 0 if case_sensitive else re.IGNORECASE
            search_pattern = pattern if use_regex else re.escape(pattern)
            
            try:
                regex = re.compile(search_pattern, flags)
            except re.error as e:
                return False, f"正则表达式错误: {str(e)}", None
            
            from .reader import FileReader
            reader = FileReader(self.workspace_root)
            
            for file_path in files:
                if len(all_matches) >= max_results:
                    break
                
                # 规范化文件路径
                file_path_resolved = Path(file_path).resolve()
                
                success, content, _ = await reader.read_file(str(file_path))
                if not success:
                    continue
                
                lines = content.split("\n")
                for line_num, line in enumerate(lines, start=1):
                    if len(all_matches) >= max_results:
                        break
                    
                    for match in regex.finditer(line):
                        # 使用规范化后的路径计算相对路径
                        try:
                            rel_path = file_path_resolved.relative_to(self.workspace_root)
                        except ValueError:
                            # 如果无法计算相对路径，使用绝对路径
                            rel_path = file_path_resolved
                        
                        all_matches.append({
                            "file": str(rel_path),
                            "line": line_num,
                            "column": match.start() + 1,
                            "text": match.group(),
                            "context": line.strip(),
                        })
            
            logger.info("file.searcher.dir_success", message="目录搜索成功", directory=str(dir_path), pattern=pattern, match_count=len(all_matches))
            return True, all_matches, str(dir_path)
        
        except Exception as e:
            logger.error("file.searcher.dir_error", message="目录搜索失败", directory=directory, error=str(e), exc_info=True)
            return False, f"目录搜索失败: {str(e)}", None

