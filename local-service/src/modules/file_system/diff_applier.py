"""
Diff 应用模块
支持应用代码变更、Diff 解析和应用
"""

import difflib
from pathlib import Path
from typing import List, Optional, Tuple

from ...config import get_config
from ...logger import get_logger
from .reader import FileReader
from .writer import FileWriter

logger = get_logger(__name__)
config = get_config()


class DiffApplier:
    """Diff 应用器"""
    
    def __init__(self, workspace_root: Optional[Path] = None):
        self.workspace_root = workspace_root or config.get_workspace_root()
        self.reader = FileReader(self.workspace_root)
        self.writer = FileWriter(self.workspace_root)
    
    def _resolve_path(self, file_path: str) -> Path:
        """解析文件路径"""
        path = Path(file_path)
        if not path.is_absolute():
            path = self.workspace_root / path
        return path.resolve()
    
    async def apply_unified_diff(
        self,
        file_path: str,
        diff_content: str,
        create_backup: bool = True,
    ) -> Tuple[bool, Optional[str], Optional[dict]]:
        """
        应用 Unified Diff 格式的变更
        
        Args:
            file_path: 文件路径
            diff_content: Diff 内容（Unified Diff 格式）
            create_backup: 是否创建备份
            
        Returns:
            (是否成功, 错误信息或None, 应用结果信息)
        """
        try:
            path = self._resolve_path(file_path)
            
            # 读取原文件
            success, original_content, _ = await self.reader.read_file(str(path))
            if not success:
                return False, f"无法读取文件: {original_content}", None
            
            # 解析 Diff
            lines = diff_content.splitlines()
            new_lines = original_content.splitlines()
            
            # 应用 Diff（简化实现，实际应该完整解析 Unified Diff）
            # 这里使用 difflib 来应用变更
            diff_lines = [line for line in lines if not line.startswith(("---", "+++", "@@"))]
            
            # 简单的行替换逻辑（实际应该更复杂）
            result_lines = new_lines.copy()
            for diff_line in diff_lines:
                if diff_line.startswith("-") and not diff_line.startswith("--"):
                    # 删除行
                    remove_line = diff_line[1:].strip()
                    if remove_line in result_lines:
                        result_lines.remove(remove_line)
                elif diff_line.startswith("+") and not diff_line.startswith("++"):
                    # 添加行
                    add_line = diff_line[1:].strip()
                    result_lines.append(add_line)
            
            new_content = "\n".join(result_lines)
            
            # 创建备份
            backup_path = None
            if create_backup:
                backup_path = path.with_suffix(path.suffix + ".backup")
                success, _, _ = await self.writer.write_file(str(backup_path), original_content)
                if not success:
                    logger.warning("diff.applier.backup_failed", message="备份失败", file_path=str(path), backup_path=str(backup_path))
            
            # 写入新内容
            success, error, _ = await self.writer.write_file(str(path), new_content)
            if not success:
                return False, error, None
            
            logger.info("diff.applier.success", message="应用 Diff 成功", file_path=str(path), backup=str(backup_path) if backup_path else None)
            return True, None, {
                "file_path": str(path),
                "backup_path": str(backup_path) if backup_path else None,
                "changes_applied": True,
            }
        
        except Exception as e:
            logger.error("diff.applier.error", message="应用 Diff 失败", file_path=file_path, error=str(e), exc_info=True)
            return False, f"应用 Diff 失败: {str(e)}", None
    
    async def apply_text_changes(
        self,
        file_path: str,
        new_content: str,
        create_backup: bool = True,
    ) -> Tuple[bool, Optional[str], Optional[dict]]:
        """
        直接应用文本变更
        
        Args:
            file_path: 文件路径
            new_content: 新内容
            create_backup: 是否创建备份
            
        Returns:
            (是否成功, 错误信息或None, 应用结果信息)
        """
        try:
            path = self._resolve_path(file_path)
            
            # 读取原文件
            success, original_content, _ = await self.reader.read_file(str(path))
            if not success:
                # 如果文件不存在，直接创建
                if "不存在" in str(original_content):
                    success, error, _ = await self.writer.write_file(str(path), new_content, create_dirs=True)
                    if not success:
                        return False, error, None
                    return True, None, {
                        "file_path": str(path),
                        "backup_path": None,
                        "changes_applied": True,
                        "file_created": True,
                    }
                return False, f"无法读取文件: {original_content}", None
            
            # 创建备份
            backup_path = None
            if create_backup:
                backup_path = path.with_suffix(path.suffix + ".backup")
                success, _, _ = await self.writer.write_file(str(backup_path), original_content)
                if not success:
                    logger.warning("diff.applier.backup_failed", message="备份失败", file_path=str(path), backup_path=str(backup_path))
            
            # 写入新内容
            success, error, _ = await self.writer.write_file(str(path), new_content)
            if not success:
                return False, error, None
            
            logger.info("diff.applier.text_success", message="应用文本变更成功", file_path=str(path), backup=str(backup_path) if backup_path else None)
            return True, None, {
                "file_path": str(path),
                "backup_path": str(backup_path) if backup_path else None,
                "changes_applied": True,
            }
        
        except Exception as e:
            logger.error("diff.applier.text_error", message="应用文本变更失败", file_path=file_path, error=str(e), exc_info=True)
            return False, f"应用文本变更失败: {str(e)}", None
    
    async def generate_diff(
        self,
        file_path: str,
        new_content: str,
        context_lines: int = 3,
    ) -> Tuple[bool, Optional[str], Optional[str]]:
        """
        生成 Unified Diff
        
        Args:
            file_path: 文件路径
            new_content: 新内容
            context_lines: 上下文行数
            
        Returns:
            (是否成功, Diff 内容或错误信息, 实际路径)
        """
        try:
            path = self._resolve_path(file_path)
            
            # 读取原文件
            success, original_content, actual_path = await self.reader.read_file(str(path))
            if not success:
                return False, f"无法读取文件: {original_content}", None
            
            # 生成 Diff
            original_lines = original_content.splitlines(keepends=True)
            new_lines = new_content.splitlines(keepends=True)
            
            diff = difflib.unified_diff(
                original_lines,
                new_lines,
                fromfile=str(path),
                tofile=str(path),
                lineterm="",
                n=context_lines,
            )
            
            diff_content = "".join(diff)
            
            logger.info("diff.applier.generate_success", message="生成 Diff 成功", file_path=str(path))
            return True, diff_content, actual_path
        
        except Exception as e:
            logger.error("diff.applier.generate_error", message="生成 Diff 失败", file_path=file_path, error=str(e), exc_info=True)
            return False, f"生成 Diff 失败: {str(e)}", None

