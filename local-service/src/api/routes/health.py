"""
健康检查路由
"""

from fastapi import APIRouter

router = APIRouter(prefix="/health", tags=["health"])


@router.get("")
async def health_check():
    """健康检查"""
    return {
        "status": "healthy",
        "service": "local-service",
        "version": "0.1.0",
    }


@router.get("/ready")
async def readiness_check():
    """就绪检查"""
    # TODO: 检查依赖服务（如 Remote Service）是否可用
    return {
        "status": "ready",
        "service": "local-service",
    }


@router.get("/live")
async def liveness_check():
    """存活检查"""
    return {
        "status": "alive",
        "service": "local-service",
    }

