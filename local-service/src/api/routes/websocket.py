"""
WebSocket 路由
"""

from typing import Optional

from fastapi import APIRouter, WebSocket, Query

from ...modules.communication.websocket.server import websocket_endpoint

router = APIRouter()


@router.websocket("/ws")
async def websocket_route(websocket: WebSocket, client_id: Optional[str] = Query(None)):
    """
    WebSocket 连接端点
    
    Args:
        websocket: WebSocket 连接
        client_id: 客户端 ID（可选，查询参数）
    """
    await websocket_endpoint(websocket, client_id)

