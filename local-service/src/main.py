"""
Local Service 主应用
FastAPI 应用入口
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.routes import health, tools, websocket, project, ast, file_change
from .config import get_config
from .logger import get_logger
from .modules.tools.builtin import register_builtin_tools
from .modules.file_watcher.manager import FileWatcherManager

logger = get_logger(__name__)
config = get_config()

# 全局文件监控管理器
_file_watcher_manager: FileWatcherManager | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    global _file_watcher_manager
    
    # 启动事件
    logger.info("local-service.startup", message="Local Service 启动", port=config.port, host=config.host)
    
    # 注意：文件监控不应该在启动时自动启动
    # 文件监控应该由 VSCode 插件根据实际打开的工作区来启动
    # 这样可以避免监控错误的工作区（如 local-service 自身的目录）
    # 如果需要启动文件监控，应该通过 API 端点 `/api/v1/file-watcher/start` 来启动
    logger.info(
        "file_watcher.not_auto_started",
        message="文件监控未自动启动（应由 VSCode 插件根据实际工作区启动）",
        config_workspace_root=str(config.get_workspace_root()) if config.workspace_root else "未配置（使用当前目录）"
    )
    
    yield
    
    # 关闭事件
    # 停止文件监控
    if _file_watcher_manager:
        try:
            await _file_watcher_manager.stop()
        except Exception as e:
            logger.warning("file_watcher.stop_failed", message="文件监控停止失败", error=str(e))
    
    logger.info("local-service.shutdown", message="Local Service 关闭")


# 创建 FastAPI 应用
app = FastAPI(
    title="Local Service",
    description="本地服务层，作为 VS Code 插件和 Remote Service 之间的桥梁",
    version="0.1.0",
    debug=config.debug,
    lifespan=lifespan,
)

# CORS 中间件
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 开发环境，生产环境需要限制
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 注册路由
app.include_router(health.router)
app.include_router(tools.router)
app.include_router(websocket.router)
app.include_router(project.router)
app.include_router(ast.router)
app.include_router(file_change.router)

# 注册内置工具
register_builtin_tools()


@app.get("/")
async def root():
    """根路径"""
    return {
        "service": "Local Service",
        "version": "0.1.0",
        "status": "running",
    }


@app.get("/health")
async def health():
    """健康检查"""
    return {
        "status": "healthy",
        "service": "local-service",
        "version": "0.1.0",
    }


if __name__ == "__main__":
    import uvicorn
    
    uvicorn.run(
        "local_service.src.main:app",
        host=config.host,
        port=config.port,
        reload=config.debug,
        log_level=config.log_level.lower(),
    )

