"""
项目信息处理
接收和存储项目信息
"""

from typing import Any, Dict, Optional

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field

from backend.src.config import get_config
from backend.src.logger import get_logger
from storage.graph.src.modules.project_storage import ProjectStorage
from backend.src.modules.project.summarizer import ProjectSummarizer

logger = get_logger(__name__)
config = get_config()

# 全局项目存储实例
_project_storage: Optional[ProjectStorage] = None


def get_project_storage() -> ProjectStorage:
    """获取项目存储实例（单例）"""
    global _project_storage
    if _project_storage is None:
        _project_storage = ProjectStorage()
    return _project_storage


class ProjectInfoRequest(BaseModel):
    """项目信息请求"""
    project_id: str = Field(..., description="项目 ID")
    workspace_root: str = Field(..., description="工作区根目录")
    project_type: Optional[str] = Field(None, description="项目类型")
    tech_stack: list[str] = Field(default_factory=list, description="技术栈")
    dependencies: list[str] = Field(default_factory=list, description="依赖列表")
    statistics: Dict[str, Any] = Field(default_factory=dict, description="统计信息")
    config_files: list[Dict[str, Any]] = Field(default_factory=list, description="配置文件列表")
    structure: Dict[str, Any] = Field(default_factory=dict, description="项目结构")


class ProjectInfoResponse(BaseModel):
    """项目信息响应"""
    project_id: str
    status: str
    message: str


async def handle_project_info(request: Request, project_info: ProjectInfoRequest) -> ProjectInfoResponse:
    """
    处理项目信息
    
    Args:
        request: FastAPI 请求对象
        project_info: 项目信息
        
    Returns:
        项目信息响应
    """
    try:
        logger.info(
            "project.info.received",
            message="收到项目信息",
            project_id=project_info.project_id,
            project_type=project_info.project_type,
            tech_stack=project_info.tech_stack,
            dependencies_count=len(project_info.dependencies),
        )
        
        # 存储项目信息到图数据库
        try:
            project_storage = get_project_storage()
            project_dict = project_info.model_dump()
            logger.debug("project.info.storing", message="开始存储项目信息", project_dict_keys=list(project_dict.keys()))
            success = await project_storage.store_project_info(project_dict)
            
            if not success:
                logger.error(
                    "project.info.store_failed",
                    message="项目信息存储失败",
                    project_id=project_info.project_id,
                )
                raise HTTPException(status_code=500, detail="项目信息存储失败")
        except HTTPException:
            raise
        except Exception as e:
            logger.error(
                "project.info.store_exception",
                message="项目信息存储异常",
                project_id=project_info.project_id,
                error=str(e),
                exc_info=True,
            )
            raise HTTPException(status_code=500, detail=f"项目信息存储异常: {str(e)}")
        
        logger.info(
            "project.info.stored",
            message="项目信息已存储",
            project_id=project_info.project_id,
        )
        
        # 异步触发项目概要分析（后台执行，不阻塞响应）
        try:
            import asyncio
            summarizer = ProjectSummarizer()
            asyncio.create_task(summarizer.summarize(project_info.project_id))
            logger.info("project.info.summary_queued", message="项目概要分析已加入队列", project_id=project_info.project_id)
        except Exception as e:
            logger.warning("project.info.summary_failed", message="项目概要分析失败（不影响响应）", error=str(e))
        
        return ProjectInfoResponse(
            project_id=project_info.project_id,
            status="success",
            message="项目信息已接收并存储",
        )
    
    except Exception as e:
        logger.error("project.info.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"处理项目信息失败: {str(e)}")


async def get_project_info(project_id: str) -> Dict[str, Any]:
    """
    获取项目信息
    
    Args:
        project_id: 项目 ID
        
    Returns:
        项目信息
    """
    try:
        logger.info("project.info.get", message="获取项目信息", project_id=project_id)
        
        # 从图数据库查询项目信息
        project_storage = get_project_storage()
        project_info = await project_storage.get_project_info(project_id)
        
        if not project_info:
            raise HTTPException(status_code=404, detail=f"项目信息未找到: {project_id}")
        
        return project_info
    
    except Exception as e:
        logger.error("project.info.get.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"获取项目信息失败: {str(e)}")


async def get_project_summary(project_id: str) -> Dict[str, Any]:
    """
    获取项目概要
    
    Args:
        project_id: 项目 ID
        
    Returns:
        项目概要
    """
    try:
        logger.info("project.summary.get", message="获取项目概要", project_id=project_id)
        
        # 生成项目概要
        summarizer = ProjectSummarizer()
        summary = await summarizer.summarize(project_id)
        
        return summary
    
    except Exception as e:
        logger.error("project.summary.get.error", message=str(e), exc_info=True)
        raise HTTPException(status_code=500, detail=f"获取项目概要失败: {str(e)}")
