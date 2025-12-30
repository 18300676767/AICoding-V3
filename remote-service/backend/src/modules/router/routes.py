"""
API 路由定义
"""

from fastapi import APIRouter, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

from backend.src.logger import get_logger
from backend.src.modules.message.models import ChatRequest, ErrorResponse
from backend.src.modules.message.validator import validate_chat_request
from backend.src.modules.router.handlers.project import ProjectInfoRequest
from backend.src.modules.router.handlers.ast import ASTUploadRequest
from backend.src.modules.router.handlers.chat import handle_chat, handle_chat_stream
from backend.src.modules.router.handlers.project import handle_project_info, get_project_info, get_project_summary
from backend.src.modules.router.handlers.ast import (
    handle_ast_delete,
    handle_ast_list_files,
    handle_ast_upload,
    handle_vector_index_init,
)
from backend.src.modules.websocket.connection import get_websocket_manager
from backend.src.modules.websocket.handler import WebSocketMessageHandler

logger = get_logger(__name__)

router = APIRouter(prefix="/api/v1", tags=["chat"])
project_router = APIRouter(prefix="/api/v1/project", tags=["project"])
ast_router = APIRouter(prefix="/api/v1/ast", tags=["ast"])
ws_router = APIRouter(tags=["websocket"])


@router.post("/chat")
async def chat_endpoint(request: Request, body: dict):
    """
    非流式聊天端点

    Args:
        request: FastAPI 请求对象
        body: 请求体

    Returns:
        聊天响应
    """
    # 验证请求
    chat_request, error = validate_chat_request(body)
    if error:
        return JSONResponse(status_code=400, content=error.model_dump(by_alias=True))

    return await handle_chat(request, chat_request)


@router.post("/chat/stream")
async def chat_stream_endpoint(request: Request, body: dict):
    """
    流式聊天端点

    Args:
        request: FastAPI 请求对象
        body: 请求体

    Returns:
        SSE 流式响应
    """
    # 验证请求
    chat_request, error = validate_chat_request(body)
    if error:
        return JSONResponse(status_code=400, content=error.model_dump(by_alias=True))

    return await handle_chat_stream(request, chat_request)


@project_router.post("/info")
async def project_info_endpoint(request: Request, project_info: ProjectInfoRequest):
    """
    项目信息接收端点
    
    Args:
        request: FastAPI 请求对象
        project_info: 项目信息
        
    Returns:
        项目信息响应
    """
    return await handle_project_info(request, project_info)


@project_router.get("/info/{project_id}")
async def get_project_info_endpoint(project_id: str):
    """
    获取项目信息端点
    
    Args:
        project_id: 项目 ID
        
    Returns:
        项目信息
    """
    return await get_project_info(project_id)


@project_router.get("/summary/{project_id}")
async def get_project_summary_endpoint(project_id: str):
    """
    获取项目概要端点
    
    Args:
        project_id: 项目 ID
        
    Returns:
        项目概要
    """
    return await get_project_summary(project_id)


@ast_router.post("/upload")
async def ast_upload_endpoint(request: Request, ast_data: ASTUploadRequest):
    """
    AST 数据上传端点
    
    Args:
        request: FastAPI 请求对象
        ast_data: AST 数据
        
    Returns:
        AST 上传响应
    """
    return await handle_ast_upload(request, ast_data)


@ast_router.get("/files")
async def ast_list_files_endpoint(
    request: Request,
    workspace_root: str,
):
    """
    AST 文件列表查询端点（用于增量同步）
    
    Args:
        request: FastAPI 请求对象
        workspace_root: 工作区根目录
        
    Returns:
        文件列表响应
    """
    return await handle_ast_list_files(request, workspace_root)


@ast_router.delete("/file")
async def ast_delete_endpoint(
    request: Request,
    file_path: str,
    workspace_root: str,
):
    """
    AST 数据删除端点
    
    Args:
        request: FastAPI 请求对象
        file_path: 文件路径
        workspace_root: 工作区根目录
        
    Returns:
        删除响应
    """
    return await handle_ast_delete(request, file_path, workspace_root)


@ast_router.post("/vector-index/init")
async def vector_index_init_endpoint(request: Request):
    """
    初始化向量索引端点
    
    Args:
        request: FastAPI 请求对象
        
    Returns:
        初始化结果
    """
    return await handle_vector_index_init(request)


@ws_router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, session_id: str, user_id: str = "default_user"):
    """
    WebSocket 端点

    Args:
        websocket: WebSocket 连接对象
        session_id: 会话 ID（查询参数）
        user_id: 用户 ID（查询参数，可选，默认 "default_user"）
    """
    ws_manager = get_websocket_manager()
    handler = WebSocketMessageHandler()

    # 建立连接
    if not await ws_manager.connect(websocket, session_id):
        return

    try:
        while True:
            # 接收消息
            data = await websocket.receive_json()
            
            # 处理消息
            response = await handler.handle_message(websocket, session_id, data)
            
            # 发送响应
            await websocket.send_json(response)
    except WebSocketDisconnect:
        logger.info(
            "websocket.endpoint.disconnected",
            f"WebSocket 连接已断开: {session_id}",
            {"session_id": session_id},
        )
    except Exception as e:
        logger.error(
            "websocket.endpoint.error",
            f"WebSocket 端点错误: {e}",
            {"session_id": session_id},
            exc_info=True,
        )
    finally:
        # 清理连接
        await ws_manager.disconnect(session_id)

