"""
Remote Service 主应用入口
FastAPI 应用骨架
"""

import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import CONTENT_TYPE_LATEST

from .config import get_config
from .logger import get_logger, log_request
from .modules.router.routes import router, project_router, ast_router, ws_router
from .modules.router.middleware.error import error_handler
from .modules.router.middleware.validation import validate_request

logger = get_logger(__name__)
config = get_config()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    # 启动时执行
    logger.info("app.starting", version=config.app_version, debug=config.debug)

    # 初始化服务（懒加载，需要时连接）
    # Redis、图数据库等采用懒加载策略，在首次使用时建立连接
    # 这样可以避免启动时的依赖问题，提高服务可用性
    
    # 初始化能力模型（如果启用）
    if config.use_prompt_engineering_v3:
        try:
            from backend.src.modules.capability.manager import get_capability_manager
            from backend.src.modules.tool.manager import ToolManager
            
            capability_manager = get_capability_manager()
            tool_manager = ToolManager()
            capability_manager.initialize_executor(tool_manager)
            
            # 加载所有能力定义
            capability_count = capability_manager.load_all_capabilities()
            logger.info(
                "app.capability.model.loaded",
                message="能力模型加载完成",
                capability_count=capability_count
            )
        except Exception as e:
            logger.warning(
                "app.capability.model.load.error",
                message=f"能力模型加载失败: {str(e)}",
                exc_info=True
            )
    
    # 初始化向量索引（如果使用Neo4j）
    try:
        from storage.graph.src.modules.connection import get_connection_manager
        from storage.graph.src.modules.vector_index import get_vector_index
        
        manager = get_connection_manager()
        if manager._provider == "neo4j":
            # 先建立连接
            try:
                await manager.connect()
            except Exception as conn_error:
                logger.warning(
                    "app.vector_index.init.connection_failed",
                    message=f"Neo4j 连接失败（向量索引将在首次使用时自动创建）: {str(conn_error)}",
                )
                # 连接失败不影响服务启动，继续执行
            else:
                # 连接成功，创建向量索引
                vector_index = get_vector_index()
                results = await vector_index.create_indexes()
                success_count = sum(1 for success in results.values() if success)
                total_count = len(results)
                logger.info(
                    "app.vector_index.init.completed",
                    message="向量索引初始化完成",
                    success_count=success_count,
                    total_count=total_count,
                    results=results,
                )
    except Exception as e:
        logger.warning(
            "app.vector_index.init.error",
            message=f"向量索引初始化失败（将在首次使用时自动创建）: {str(e)}",
            exc_info=True
        )

    yield

    # 关闭时执行
    logger.info("app.shutting_down")


# 创建 FastAPI 应用
app = FastAPI(
    title=config.app_name,
    version=config.app_version,
    debug=config.debug,
    lifespan=lifespan,
)

# 配置 CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.cors_origins,
    allow_credentials=config.cors_allow_credentials,
    allow_methods=config.cors_allow_methods,
    allow_headers=config.cors_allow_headers,
)

# 注册错误处理和验证中间件
error_handler(app)
validate_request(app)

# 注册路由
app.include_router(router)
app.include_router(project_router)
app.include_router(ast_router)
app.include_router(ws_router)


@app.middleware("http")
async def logging_middleware(request: Request, call_next):
    """请求日志中间件"""
    start_time = time.time()
    response = await call_next(request)
    duration_ms = (time.time() - start_time) * 1000

    log_request(
        logger,
        method=request.method,
        path=request.url.path,
        status_code=response.status_code,
        duration_ms=duration_ms,
    )

    return response


@app.get("/")
async def root():
    """根路径健康检查"""
    return {
        "service": config.app_name,
        "version": config.app_version,
        "status": "running",
    }


@app.get("/health")
async def health():
    """健康检查端点"""
    health_status = {"status": "healthy", "services": {}}

    # 检查 Redis 连接（可选）
    try:
        from storage.redis.src.modules.connection import get_connection_manager
        redis_manager = get_connection_manager()
        is_redis_ok = await redis_manager.ping()
        health_status["services"]["redis"] = "healthy" if is_redis_ok else "unavailable"
    except Exception as e:
        health_status["services"]["redis"] = f"error: {str(e)}"

    # 检查图数据库连接（可选）
    try:
        from storage.graph.src.modules.connection import get_connection_manager as get_graph_manager
        graph_manager = get_graph_manager()
        # 图数据库采用懒加载，检查配置是否可用
        if graph_manager._config.uri and graph_manager._config.uri != "bolt://localhost:7687":
            health_status["services"]["graphdb"] = "configured"
        else:
            # 尝试连接测试
            try:
                await graph_manager.connect()
                driver = graph_manager.get_driver()
                if driver:
                    health_status["services"]["graphdb"] = "healthy"
                    await graph_manager.disconnect()  # 测试后断开
                else:
                    health_status["services"]["graphdb"] = "not_configured"
            except Exception as conn_e:
                health_status["services"]["graphdb"] = f"connection_error: {str(conn_e)[:50]}"
    except Exception as e:
        health_status["services"]["graphdb"] = f"error: {str(e)[:50]}"

    # 检查 LLM 适配器（可选）
    try:
        from model.src.modules.adapter.factory import LLMAdapterFactory
        adapter = LLMAdapterFactory.get_default()
        is_llm_ok = await adapter.is_available()
        health_status["services"]["llm"] = "healthy" if is_llm_ok else "unavailable"
    except Exception as e:
        health_status["services"]["llm"] = f"error: {str(e)}"

    # 如果关键服务不可用，返回部分健康状态
    if health_status["services"].get("llm") == "unavailable":
        health_status["status"] = "degraded"

    return health_status


@app.get("/metrics")
async def metrics():
    """Prometheus 指标端点"""
    from shared.observability.metrics import get_metrics_collector
    from fastapi.responses import Response

    collector = get_metrics_collector()
    return Response(
        content=collector.get_metrics(),
        media_type=CONTENT_TYPE_LATEST,
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "backend.src.main:app",
        host=config.host,
        port=config.port,
        reload=config.debug,
        workers=config.workers if not config.debug else 1,
    )

