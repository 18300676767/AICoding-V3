"""
文件变化相关 API 路由
"""

from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from ...config import get_config
from ...logger import get_logger
from ...modules.ast_parser.service import ASTParserService
from ...modules.ast_parser.parser_factory import ASTParserFactory
from ...modules.file_metadata.extractor import FileMetadataExtractor
from ...modules.communication.http.client import get_remote_client

logger = get_logger(__name__)
config = get_config()


def _infer_workspace_root(file_path: Path) -> Path | None:
    """
    从文件路径推断工作区根目录
    
    向上查找包含项目标识文件的目录（如 .git, package.json, pyproject.toml 等）
    
    Args:
        file_path: 文件路径
        
    Returns:
        工作区根目录，如果无法推断则返回 None
    """
    current = file_path.resolve()
    
    # 项目标识文件/目录
    project_markers = [
        ".git",
        "package.json",
        "pyproject.toml",
        "requirements.txt",
        "pom.xml",
        "build.gradle",
        "Cargo.toml",
        "go.mod",
        ".vscode",
        ".idea",
    ]
    
    # 向上查找，最多查找 10 层
    max_depth = 10
    depth = 0
    
    while current != current.parent and depth < max_depth:
        # 检查当前目录是否包含项目标识文件
        for marker in project_markers:
            marker_path = current / marker
            if marker_path.exists():
                logger.debug(
                    "file_change.infer_workspace_root.found",
                    message="找到工作区根目录",
                    file_path=str(file_path),
                    workspace_root=str(current),
                    marker=marker
                )
                return current
        
        current = current.parent
        depth += 1
    
    return None

router = APIRouter(prefix="/api/v1/file-change", tags=["file-change"])


class FileChangeRequest(BaseModel):
    """文件变化请求"""
    file_path: str
    change_type: str  # created, modified, deleted


class FileChangeResponse(BaseModel):
    """文件变化响应"""
    file_path: str
    change_type: str
    status: str
    message: str
    ast_parsed: bool


@router.post("/notify", response_model=FileChangeResponse)
async def notify_file_change(
    request: FileChangeRequest,
    workspace_root: Optional[str] = Query(None, description="工作区根目录"),
    parse_ast: bool = Query(True, description="是否解析 AST"),
    upload: bool = Query(True, description="是否自动上传到 remote-service"),
):
    """
    通知文件变化
    
    Args:
        request: 文件变化请求
        workspace_root: 工作区根目录
        parse_ast: 是否解析 AST
        upload: 是否自动上传到 remote-service
        
    Returns:
        文件变化响应
    """
    try:
        file_path = Path(request.file_path)
        
        # 确定工作区根目录
        if workspace_root:
            root = Path(workspace_root)
        else:
            # 如果未提供 workspace_root，从文件路径推断
            # 向上查找包含项目标识文件的目录（如 .git, package.json, pyproject.toml 等）
            root = _infer_workspace_root(file_path)
            if not root:
                # 如果无法推断，使用文件所在目录的父目录（至少比使用 local-service 目录好）
                root = file_path.resolve().parent
                logger.warning(
                    "file_change.notify.workspace_inferred",
                    message="无法从文件路径推断工作区根目录，使用文件所在目录",
                    file_path=str(file_path),
                    inferred_root=str(root)
                )
        
        if not root.exists():
            raise HTTPException(status_code=404, detail=f"工作区根目录不存在: {root}")
        
        # 检查路径是否存在（删除操作除外）
        if request.change_type != "deleted" and not file_path.exists():
            logger.warning("file_change.notify.path_not_found", message="路径不存在", file_path=str(file_path))
            return FileChangeResponse(
                file_path=str(file_path),
                change_type=request.change_type,
                status="skipped",
                message="路径不存在",
                ast_parsed=False,
            )
        
        # 检查路径是否是文件夹（文件夹不需要解析 AST）
        if file_path.exists() and file_path.is_dir():
            logger.debug("file_change.notify.is_directory", message="路径是文件夹，跳过 AST 解析", file_path=str(file_path))
            return FileChangeResponse(
                file_path=str(file_path),
                change_type=request.change_type,
                status="success",
                message="文件夹变化已处理（无需解析 AST）",
                ast_parsed=False,
            )
        
        ast_parsed = False
        
        # 处理文件（仅对创建和修改操作，且必须是文件）
        if parse_ast and request.change_type in ["created", "modified"] and file_path.is_file():
            try:
                # 检查是否是代码文件（支持 AST 解析）
                if ASTParserFactory.is_supported(file_path):
                    # 代码文件：解析 AST
                    service = ASTParserService(root)
                    result = service.parse_file(file_path)
                    
                    if result:
                        ast_parsed = True
                        
                        # 自动上传到 remote-service
                        if upload:
                            try:
                                remote_client = get_remote_client()
                                import asyncio
                                ast_data = {
                                    "workspace_root": str(root),
                                    "total_files": 1,
                                    "parsed_files": 1,
                                    "files": [result],
                                }
                                asyncio.create_task(remote_client.upload_ast_data(ast_data))
                                logger.info("file_change.notify.upload_queued", message="AST 数据已加入上传队列", file_path=str(file_path))
                            except Exception as e:
                                logger.warning("file_change.notify.upload_failed", message="AST 数据上传失败（不影响响应）", error=str(e))
                        
                        logger.info("file_change.notify.ast_parsed", message="文件 AST 解析成功", file_path=str(file_path))
                    else:
                        logger.warning("file_change.notify.ast_parse_failed", message="文件 AST 解析失败", file_path=str(file_path))
                
                # 检查是否是非代码文件（支持元数据提取）
                elif FileMetadataExtractor.is_supported(file_path):
                    # 非代码文件：提取元数据并创建文件节点
                    metadata = FileMetadataExtractor.extract_metadata(file_path)
                    
                    if metadata:
                        ast_parsed = True
                        
                        # 创建类似 AST 的结构（用于统一存储格式）
                        from ...modules.ast_parser.base import ASTNode
                        file_node = ASTNode(
                            node_type="File",
                            name=file_path.name,
                            start_line=1,
                            end_line=1,
                            metadata=metadata,
                        )
                        
                        result = {
                            "file_path": str(file_path),
                            "relative_path": str(file_path.relative_to(root)) if root and root in file_path.parents else str(file_path),
                            "ast": file_node.to_dict(),
                            "relationships": {},  # 非代码文件没有代码关系
                        }
                        
                        # 自动上传到 remote-service
                        if upload:
                            try:
                                remote_client = get_remote_client()
                                import asyncio
                                ast_data = {
                                    "workspace_root": str(root),
                                    "total_files": 1,
                                    "parsed_files": 1,
                                    "files": [result],
                                }
                                asyncio.create_task(remote_client.upload_ast_data(ast_data))
                                logger.info("file_change.notify.metadata_upload_queued", message="文件元数据已加入上传队列", file_path=str(file_path), file_type=metadata.get("file_type"))
                            except Exception as e:
                                logger.warning("file_change.notify.metadata_upload_failed", message="文件元数据上传失败（不影响响应）", error=str(e))
                        
                        logger.info("file_change.notify.metadata_extracted", message="文件元数据提取成功", file_path=str(file_path), file_type=metadata.get("file_type"))
                    else:
                        logger.warning("file_change.notify.metadata_extract_failed", message="文件元数据提取失败", file_path=str(file_path))
                else:
                    # 不支持的文件类型，记录日志但不处理
                    logger.debug("file_change.notify.unsupported_file_type", message="不支持的文件类型，跳过处理", file_path=str(file_path), extension=file_path.suffix)
                    
            except Exception as e:
                logger.error("file_change.notify.processing_error", message="文件处理异常", file_path=str(file_path), error=str(e), exc_info=True)
        
        # 处理删除操作
        if request.change_type == "deleted":
            try:
                # 删除图数据库中的 AST 数据
                if upload:
                    try:
                        remote_client = get_remote_client()
                        import asyncio
                        asyncio.create_task(remote_client.delete_ast_data(str(file_path), str(root)))
                        logger.info("file_change.notify.delete_queued", message="文件删除请求已加入队列", file_path=str(file_path))
                    except Exception as e:
                        logger.warning("file_change.notify.delete_failed", message="文件删除请求失败（不影响响应）", error=str(e))
                
                return FileChangeResponse(
                    file_path=str(file_path),
                    change_type=request.change_type,
                    status="success",
                    message="文件删除已处理",
                    ast_parsed=False,
                )
            except Exception as e:
                logger.error("file_change.notify.delete_error", message="处理文件删除异常", file_path=str(file_path), error=str(e), exc_info=True)
                # 即使删除失败，也返回成功（因为文件已经不存在了）
                return FileChangeResponse(
                    file_path=str(file_path),
                    change_type=request.change_type,
                    status="success",
                    message="文件删除已处理（删除图数据可能失败）",
                    ast_parsed=False,
                )
        
        return FileChangeResponse(
            file_path=str(file_path),
            change_type=request.change_type,
            status="success",
            message="文件变化已处理",
            ast_parsed=ast_parsed,
        )
    
    except Exception as e:
        logger.error("file_change.notify.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"处理文件变化失败: {str(e)}")

