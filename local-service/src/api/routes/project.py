"""
项目相关 API 路由
"""

import asyncio
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from ...config import get_config
from ...logger import get_logger
from ...modules.project.scanner import ProjectScanner
from ...modules.project.detector import ProjectDetector
from ...modules.project.summarizer import ProjectSummarizer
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
                f"project.api.{task_name}.background_error",
                message=f"后台任务执行失败: {task_name}",
                error=str(e),
                exc_info=True,
            )
    
    task.add_done_callback(log_exception)

router = APIRouter(prefix="/api/v1/project", tags=["project"])


class ProjectInfoResponse(BaseModel):
    """项目信息响应"""
    project_id: str
    workspace_root: str
    project_type: Optional[str]
    tech_stack: list[str]
    dependencies: list[str]
    statistics: dict
    config_files: list[dict]
    structure: dict


@router.get("/info", response_model=ProjectInfoResponse)
async def get_project_info(
    workspace_root: Optional[str] = Query(None, description="工作区根目录"),
    max_depth: Optional[int] = Query(None, description="最大扫描深度"),
):
    """
    获取项目信息
    
    Args:
        workspace_root: 工作区根目录，如果为 None 则从配置获取
        max_depth: 最大扫描深度
        
    Returns:
        项目信息
    """
    try:
        # 记录接收到的参数
        logger.info(
            "project.api.info.request",
            message="收到项目信息获取请求",
            workspace_root=workspace_root,
            config_workspace_root=str(config.get_workspace_root())
        )
        
        # 确定工作区根目录
        if workspace_root:
            root = Path(workspace_root)
            logger.info("project.api.info.workspace", message="使用请求中的工作区根目录", workspace_root=str(root))
        else:
            root = Path(config.get_workspace_root())
            logger.warning("project.api.info.workspace", message="未提供工作区根目录，使用配置的默认值", workspace_root=str(root))
        
        if not root.exists():
            raise HTTPException(status_code=404, detail=f"工作区根目录不存在: {root}")
        
        # 汇总项目信息
        summarizer = ProjectSummarizer(root)
        summary = summarizer.summarize(max_depth=max_depth)
        
        # 自动上传到 remote-service（后台异步，不阻塞响应）
        try:
            remote_client = get_remote_client()
            # 使用 asyncio.create_task 在后台执行，不等待结果
            task = asyncio.create_task(remote_client.upload_project_info(summary))
            _handle_background_task(task, "upload_project_info")
            logger.info("project.api.upload_queued", message="项目信息已加入上传队列", project_id=summary.get("project_id"))
        except Exception as e:
            logger.warning("project.api.upload_failed", message="项目信息上传失败（不影响响应）", error=str(e))
        
        return ProjectInfoResponse(**summary)
    
    except Exception as e:
        logger.error("project.api.get_info.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"获取项目信息失败: {str(e)}")


@router.post("/scan")
async def scan_project(
    workspace_root: Optional[str] = Query(None, description="工作区根目录"),
    max_depth: Optional[int] = Query(None, description="最大扫描深度"),
):
    """
    扫描项目
    
    Args:
        workspace_root: 工作区根目录
        max_depth: 最大扫描深度
        
    Returns:
        扫描结果
    """
    try:
        # 确定工作区根目录
        if workspace_root:
            root = Path(workspace_root)
        else:
            root = Path(config.get_workspace_root())
        
        if not root.exists():
            raise HTTPException(status_code=404, detail=f"工作区根目录不存在: {root}")
        
        # 扫描项目
        scanner = ProjectScanner(root)
        result = scanner.scan(max_depth=max_depth)
        
        return result
    
    except Exception as e:
        logger.error("project.api.scan.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"扫描项目失败: {str(e)}")


@router.get("/summary")
async def get_project_summary(
    workspace_root: Optional[str] = Query(None, description="工作区根目录"),
):
    """
    获取项目概要
    
    Args:
        workspace_root: 工作区根目录
        
    Returns:
        项目概要
    """
    try:
        # 确定工作区根目录
        if workspace_root:
            root = Path(workspace_root)
        else:
            root = Path(config.get_workspace_root())
        
        if not root.exists():
            raise HTTPException(status_code=404, detail=f"工作区根目录不存在: {root}")
        
        # 汇总项目信息
        summarizer = ProjectSummarizer(root)
        summary = summarizer.summarize()
        
        # 自动上传到 remote-service（后台异步，不阻塞响应）
        try:
            remote_client = get_remote_client()
            task = asyncio.create_task(remote_client.upload_project_info(summary))
            _handle_background_task(task, "upload_project_info")
            logger.info("project.api.upload_queued", message="项目概要已加入上传队列", project_id=summary.get("project_id"))
        except Exception as e:
            logger.warning("project.api.upload_failed", message="项目概要上传失败（不影响响应）", error=str(e))
        
        return summary
    
    except Exception as e:
        logger.error("project.api.get_summary.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"获取项目概要失败: {str(e)}")

