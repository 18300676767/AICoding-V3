"""
AST 解析相关 API 路由
"""

import asyncio
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from ...config import get_config
from ...logger import get_logger
from ...modules.ast_parser.service import ASTParserService
from ...modules.communication.http.client import get_remote_client

logger = get_logger(__name__)
config = get_config()


def _handle_background_task(task: asyncio.Task, task_name: str):
    """处理后台任务，确保异常被正确捕获和记录"""
    def log_exception(task: asyncio.Task):
        try:
            task.result()
        except Exception as e:
            logger.error(
                f"ast.api.{task_name}.background_error",
                message=f"后台任务执行失败: {task_name}",
                error=str(e),
                exc_info=True,
            )
    
    task.add_done_callback(log_exception)

router = APIRouter(prefix="/api/v1/ast", tags=["ast"])


class ASTParseRequest(BaseModel):
    """AST 解析请求"""
    file_paths: List[str]


class ASTParseResponse(BaseModel):
    """AST 解析响应"""
    workspace_root: str
    total_files: int
    parsed_files: int
    files: List[dict]


@router.post("/parse", response_model=ASTParseResponse)
async def parse_files(
    request: ASTParseRequest,
    workspace_root: Optional[str] = Query(None, description="工作区根目录"),
    upload: bool = Query(True, description="是否自动上传到 remote-service"),
):
    """
    解析文件 AST
    
    Args:
        request: 解析请求
        workspace_root: 工作区根目录
        upload: 是否自动上传到 remote-service
        
    Returns:
        解析结果
    """
    try:
        # 确定工作区根目录
        if workspace_root:
            root = Path(workspace_root)
        else:
            root = Path(config.get_workspace_root())
        
        if not root.exists():
            raise HTTPException(status_code=404, detail=f"工作区根目录不存在: {root}")
        
        # 解析文件
        service = ASTParserService(root)
        file_paths = [Path(fp) for fp in request.file_paths]
        results = service.parse_files(file_paths)
        
        result = {
            "workspace_root": str(root),
            "total_files": len(file_paths),
            "parsed_files": len(results),
            "files": results,
        }
        
        # 自动上传到 remote-service
        if upload and results:
            try:
                remote_client = get_remote_client()
                task = asyncio.create_task(remote_client.upload_ast_data(result))
                _handle_background_task(task, "upload_ast_data")
                logger.info("ast.api.upload_queued", message="AST 数据已加入上传队列", file_count=len(results))
            except Exception as e:
                logger.warning("ast.api.upload_failed", message="AST 数据上传失败（不影响响应）", error=str(e))
        
        return ASTParseResponse(**result)
    
    except Exception as e:
        logger.error("ast.api.parse.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"解析文件失败: {str(e)}")


@router.post("/parse-project")
async def parse_project(
    workspace_root: Optional[str] = Query(None, description="工作区根目录"),
    max_files: Optional[int] = Query(None, description="最大解析文件数"),
    upload: bool = Query(True, description="是否自动上传到 remote-service"),
    incremental: bool = Query(True, description="是否使用增量同步（只同步变更的文件）"),
):
    """
    解析整个项目
    
    Args:
        workspace_root: 工作区根目录
        max_files: 最大解析文件数（None 表示不限制）
        upload: 是否自动上传到 remote-service
        incremental: 是否使用增量同步（只同步变更的文件，并清理已删除的文件）
        
    Returns:
        项目解析结果
    """
    try:
        # 记录接收到的参数
        logger.info(
            "ast.api.parse_project.request",
            message="收到项目 AST 解析请求",
            workspace_root=workspace_root,
            max_files=max_files,
            incremental=incremental,
            config_workspace_root=str(config.get_workspace_root())
        )
        
        # 确定工作区根目录
        if workspace_root:
            root = Path(workspace_root)
            logger.info("ast.api.parse_project.workspace", message="使用请求中的工作区根目录", workspace_root=str(root))
        else:
            root = Path(config.get_workspace_root())
            logger.warning("ast.api.parse_project.workspace", message="未提供工作区根目录，使用配置的默认值", workspace_root=str(root))
        
        if not root.exists():
            raise HTTPException(status_code=404, detail=f"工作区根目录不存在: {root}")
        
        # 如果使用增量同步，先查询图数据库中的文件列表
        db_files = None
        if incremental and upload:
            try:
                remote_client = get_remote_client()
                # 查询图数据库中的文件列表
                list_result = await remote_client.list_ast_files(str(root))
                db_files = set(list_result.get("files", []))
                logger.info(
                    "ast.api.parse_project.db_files_loaded",
                    message="已加载图数据库中的文件列表",
                    workspace_root=str(root),
                    db_file_count=len(db_files),
                )
            except Exception as e:
                logger.warning("ast.api.parse_project.incremental_fallback", message="增量同步失败，回退到全量同步", error=str(e))
                db_files = None
        
        # 解析项目
        service = ASTParserService(root)
        
        # 如果使用增量同步，只解析新增或变更的文件
        if incremental and db_files is not None:
            # 扫描项目文件
            project_files = set()
            for file_path in root.rglob("*"):
                if file_path.is_file():
                    project_files.add(str(file_path))
            
            # 确定需要同步的文件（新增的文件）
            files_to_sync = project_files - db_files
            files_to_delete = db_files - project_files
            
            logger.info(
                "ast.api.parse_project.incremental",
                message="增量同步模式",
                total_files=len(project_files),
                new_files=len(files_to_sync),
                deleted_files=len(files_to_delete),
            )
            
            # 只解析新增的文件
            if files_to_sync:
                file_paths = [Path(fp) for fp in files_to_sync]
                results = service.parse_files(file_paths)
                result = {
                    "workspace_root": str(root),
                    "total_files": len(project_files),
                    "parsed_files": len(results),
                    "files": results,
                }
            else:
                # 没有新文件，返回空结果
                result = {
                    "workspace_root": str(root),
                    "total_files": len(project_files),
                    "parsed_files": 0,
                    "files": [],
                }
            
            # 删除已删除的文件
            if files_to_delete:
                logger.info(
                    "ast.api.parse_project.deleting_files",
                    message="开始删除已删除的文件",
                    file_count=len(files_to_delete),
                )
                remote_client = get_remote_client()
                for file_path in files_to_delete:
                    try:
                        await remote_client.delete_ast_data(file_path, str(root))
                    except Exception as e:
                        logger.warning(
                            "ast.api.parse_project.delete_failed",
                            message="删除文件失败",
                            file_path=file_path,
                            error=str(e),
                        )
        else:
            # 全量同步：解析所有文件
            result = service.parse_project(max_files=max_files)
        
        # 自动上传到 remote-service
        if upload and result.get("files"):
            try:
                remote_client = get_remote_client()
                task = asyncio.create_task(remote_client.upload_ast_data(result))
                _handle_background_task(task, "upload_ast_data")
                logger.info("ast.api.upload_queued", message="项目 AST 数据已加入上传队列", file_count=len(result.get("files", [])))
            except Exception as e:
                logger.warning("ast.api.upload_failed", message="项目 AST 数据上传失败（不影响响应）", error=str(e))
        
        return result
    
    except Exception as e:
        logger.error("ast.api.parse_project.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"解析项目失败: {str(e)}")

