"""
项目快照模块
生成、加载和比较项目快照
"""

import hashlib
import json
from pathlib import Path
from typing import Any, Dict, List, Optional

from ...config import get_config
from ...logger import get_logger

logger = get_logger(__name__)
config = get_config()


class ProjectSnapshot:
    """项目快照"""
    
    def __init__(
        self,
        workspace_root: str,
        files: List[Dict[str, Any]],
        metadata: Optional[Dict[str, Any]] = None,
    ):
        self.workspace_root = workspace_root
        self.files = files
        self.metadata = metadata or {}
        self.timestamp = self.metadata.get("timestamp")
        self.version = self.metadata.get("version", "1.0")
    
    def to_dict(self) -> Dict[str, Any]:
        """转换为字典"""
        return {
            "workspace_root": self.workspace_root,
            "files": self.files,
            "metadata": {
                **self.metadata,
                "timestamp": self.timestamp,
                "version": self.version,
            },
        }
    
    def save(self, file_path: Path):
        """保存快照到文件"""
        with open(file_path, "w", encoding="utf-8") as f:
            json.dump(self.to_dict(), f, indent=2, ensure_ascii=False)
        logger.info("project.snapshot.saved", message="快照已保存", file_path=str(file_path), file_count=len(self.files))
    
    @classmethod
    def load(cls, file_path: Path) -> "ProjectSnapshot":
        """从文件加载快照"""
        with open(file_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        
        snapshot = cls(
            workspace_root=data["workspace_root"],
            files=data["files"],
            metadata=data.get("metadata", {}),
        )
        logger.info("project.snapshot.loaded", message="快照已加载", file_path=str(file_path), file_count=len(snapshot.files))
        return snapshot


class SnapshotGenerator:
    """项目快照生成器"""
    
    def __init__(self, workspace_root: Optional[Path] = None):
        self.workspace_root = workspace_root or config.get_workspace_root()
    
    def _calculate_file_hash(self, file_path: Path) -> str:
        """计算文件哈希"""
        try:
            with open(file_path, "rb") as f:
                content = f.read()
            return hashlib.sha256(content).hexdigest()
        except Exception as e:
            logger.warning("snapshot.generator.hash_error", message="计算文件哈希失败", file_path=str(file_path), error=str(e))
            return ""
    
    async def generate(
        self,
        include_patterns: Optional[List[str]] = None,
        exclude_patterns: Optional[List[str]] = None,
        max_file_size: Optional[int] = None,
    ) -> ProjectSnapshot:
        """
        生成项目快照
        
        Args:
            include_patterns: 包含的文件模式（如 ["*.py", "*.ts"]）
            exclude_patterns: 排除的文件模式（如 ["*.pyc", "__pycache__"]）
            max_file_size: 最大文件大小（字节，超过的文件不包含内容）
            
        Returns:
            项目快照
        """
        import time
        from fnmatch import fnmatch
        
        files = []
        exclude_patterns = exclude_patterns or [
            "*.pyc",
            "__pycache__",
            "*.pyo",
            ".git",
            ".venv",
            "venv",
            "node_modules",
            ".pytest_cache",
        ]
        
        max_size = max_file_size or config.max_file_size
        
        # 遍历文件
        for file_path in self.workspace_root.rglob("*"):
            if not file_path.is_file():
                continue
            
            # 检查排除模式
            relative_path = file_path.relative_to(self.workspace_root)
            if any(fnmatch(str(relative_path), pattern) for pattern in exclude_patterns):
                continue
            
            # 检查包含模式
            if include_patterns:
                if not any(fnmatch(str(relative_path), pattern) for pattern in include_patterns):
                    continue
            
            # 获取文件信息
            try:
                stat = file_path.stat()
                file_size = stat.st_size
                
                # 计算哈希
                file_hash = self._calculate_file_hash(file_path)
                
                # 读取内容（如果文件不太大）
                content = None
                if file_size <= max_size:
                    try:
                        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                            content = f.read()
                    except Exception:
                        pass
                
                files.append({
                    "path": str(relative_path),
                    "size": file_size,
                    "hash": file_hash,
                    "content": content,
                    "mtime": stat.st_mtime,
                })
            except Exception as e:
                logger.warning("snapshot.generator.file_error", message="处理文件失败", file_path=str(file_path), error=str(e))
        
        # 创建快照
        snapshot = ProjectSnapshot(
            workspace_root=str(self.workspace_root),
            files=files,
            metadata={
                "timestamp": time.time(),
                "version": "1.0",
                "file_count": len(files),
            },
        )
        
        logger.info("snapshot.generator.generated", message="项目快照已生成", file_count=len(files), workspace_root=str(self.workspace_root))
        return snapshot
    
    def compare(
        self,
        snapshot1: ProjectSnapshot,
        snapshot2: ProjectSnapshot,
    ) -> Dict[str, Any]:
        """
        比较两个快照
        
        Args:
            snapshot1: 第一个快照
            snapshot2: 第二个快照
            
        Returns:
            比较结果
        """
        # 构建文件映射
        files1 = {f["path"]: f for f in snapshot1.files}
        files2 = {f["path"]: f for f in snapshot2.files}
        
        # 找出新增、删除、修改的文件
        added = [f for path, f in files2.items() if path not in files1]
        deleted = [f for path, f in files1.items() if path not in files2]
        modified = []
        
        for path in files1:
            if path in files2:
                f1 = files1[path]
                f2 = files2[path]
                if f1["hash"] != f2["hash"]:
                    modified.append({
                        "path": path,
                        "old": f1,
                        "new": f2,
                    })
        
        result = {
            "added": [f["path"] for f in added],
            "deleted": [f["path"] for f in deleted],
            "modified": [m["path"] for m in modified],
            "added_count": len(added),
            "deleted_count": len(deleted),
            "modified_count": len(modified),
        }
        
        logger.info("snapshot.generator.compared", message="快照比较完成", added=len(added), deleted=len(deleted), modified=len(modified))
        return result

