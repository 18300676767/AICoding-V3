"""
AST 同步模块
实现增量同步：只同步变更的文件，清理已删除的文件
"""

import hashlib
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

from .service import ASTParserService
from .parser_factory import ASTParserFactory
from ...modules.file_metadata.extractor import FileMetadataExtractor
from ...logger import get_logger
from ...modules.communication.http.client import get_remote_client

logger = get_logger(__name__)


class ASTSyncService:
    """AST 同步服务"""
    
    def __init__(self, workspace_root: Path):
        """
        初始化同步服务
        
        Args:
            workspace_root: 工作区根目录
        """
        self.workspace_root = workspace_root
        self.parser_service = ASTParserService(workspace_root)
    
    def calculate_file_hash(self, file_path: Path) -> Optional[str]:
        """
        计算文件哈希值（用于检测文件是否变更）
        
        Args:
            file_path: 文件路径
            
        Returns:
            文件哈希值（SHA256），如果文件不存在或读取失败返回 None
        """
        try:
            if not file_path.exists() or not file_path.is_file():
                return None
            
            hash_obj = hashlib.sha256()
            with open(file_path, "rb") as f:
                # 读取文件内容（限制大小，避免大文件）
                chunk_size = 8192
                max_size = 10 * 1024 * 1024  # 10MB
                size = 0
                while True:
                    chunk = f.read(chunk_size)
                    if not chunk:
                        break
                    hash_obj.update(chunk)
                    size += len(chunk)
                    if size > max_size:
                        # 大文件只计算前10MB的哈希
                        break
            
            return hash_obj.hexdigest()
            
        except Exception as e:
            logger.warning("ast.sync.hash_error", message="计算文件哈希失败", file_path=str(file_path), error=str(e))
            return None
    
    def scan_project_files(self) -> Dict[str, Dict[str, any]]:
        """
        扫描项目中的所有文件（代码文件和非代码文件）
        
        Returns:
            文件信息字典：{file_path: {hash, mtime, type, ...}}
        """
        files_info = {}
        
        # 扫描代码文件
        for file_path in self.workspace_root.rglob("*"):
            if not file_path.is_file():
                continue
            
            file_hash = self.calculate_file_hash(file_path)
            if not file_hash:
                continue
            
            file_info = {
                "path": str(file_path),
                "relative_path": str(file_path.relative_to(self.workspace_root)),
                "hash": file_hash,
                "mtime": file_path.stat().st_mtime,
            }
            
            # 判断文件类型
            if ASTParserFactory.is_supported(file_path):
                file_info["type"] = "code"
            elif FileMetadataExtractor.is_supported(file_path):
                file_info["type"] = "metadata"
            else:
                file_info["type"] = "unsupported"
            
            files_info[str(file_path)] = file_info
        
        logger.info(
            "ast.sync.scan_completed",
            message="项目文件扫描完成",
            total_files=len(files_info),
            workspace_root=str(self.workspace_root),
        )
        
        return files_info
    
    async def sync_project(
        self,
        db_files: Optional[Set[str]] = None,
        incremental: bool = True,
    ) -> Dict[str, any]:
        """
        同步项目到图数据库
        
        Args:
            db_files: 图数据库中已存在的文件路径集合（用于增量同步）
            incremental: 是否使用增量同步（只同步变更的文件）
            
        Returns:
            同步结果
        """
        logger.info(
            "ast.sync.start",
            message="开始同步项目",
            workspace_root=str(self.workspace_root),
            incremental=incremental,
        )
        
        # 扫描项目文件
        project_files = self.scan_project_files()
        project_file_paths = set(project_files.keys())
        
        # 确定需要同步的文件
        if incremental and db_files:
            # 增量同步：只同步新增或变更的文件
            new_files = project_file_paths - db_files
            # 注意：无法通过哈希比较检测变更（需要从数据库获取哈希），所以暂时同步所有项目中的文件
            # 未来可以改进：在数据库中存储文件哈希，只同步哈希不同的文件
            files_to_sync = new_files
            files_to_delete = db_files - project_file_paths
        else:
            # 全量同步：同步所有文件
            files_to_sync = project_file_paths
            files_to_delete = db_files - project_file_paths if db_files else set()
        
        logger.info(
            "ast.sync.files_determined",
            message="确定需要同步的文件",
            total_files=len(project_files),
            files_to_sync=len(files_to_sync),
            files_to_delete=len(files_to_delete),
        )
        
        # 解析需要同步的文件
        results = []
        for file_path_str in files_to_sync:
            file_path = Path(file_path_str)
            file_info = project_files[file_path_str]
            
            try:
                if file_info["type"] == "code":
                    # 代码文件：解析 AST
                    result = self.parser_service.parse_file(file_path)
                    if result:
                        results.append(result)
                elif file_info["type"] == "metadata":
                    # 非代码文件：提取元数据
                    metadata = FileMetadataExtractor.extract_metadata(file_path)
                    if metadata:
                        from .base import ASTNode
                        file_node = ASTNode(
                            node_type="File",
                            name=file_path.name,
                            start_line=1,
                            end_line=1,
                            metadata=metadata,
                        )
                        result = {
                            "file_path": str(file_path),
                            "relative_path": file_info["relative_path"],
                            "ast": file_node.to_dict(),
                            "relationships": {},
                        }
                        results.append(result)
            except Exception as e:
                logger.warning(
                    "ast.sync.file_error",
                    message="文件同步失败",
                    file_path=str(file_path),
                    error=str(e),
                )
        
        # 构建同步结果
        sync_result = {
            "workspace_root": str(self.workspace_root),
            "total_files": len(project_files),
            "synced_files": len(results),
            "files_to_delete": list(files_to_delete),
            "files": results,
        }
        
        logger.info(
            "ast.sync.completed",
            message="项目同步完成",
            total_files=len(project_files),
            synced_files=len(results),
            files_to_delete=len(files_to_delete),
        )
        
        return sync_result

