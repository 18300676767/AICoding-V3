"""
WebSocket 服务器
管理 WebSocket 连接和消息路由
"""

from typing import Dict, Optional

from fastapi import WebSocket, WebSocketDisconnect

from .handler import WebSocketHandler
from .protocol import MessageType, create_message

from src.logger import get_logger

logger = get_logger(__name__)


class WebSocketManager:
    """WebSocket 连接管理器（单例）"""
    
    _instance: Optional["WebSocketManager"] = None
    _connections: Dict[str, WebSocketHandler] = {}
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance
    
    def register(self, client_id: str, handler: WebSocketHandler):
        """注册连接"""
        self._connections[client_id] = handler
        logger.info("websocket.manager.registered", message="注册连接", client_id=client_id, total_connections=len(self._connections))
    
    def unregister(self, client_id: str):
        """注销连接"""
        if client_id in self._connections:
            del self._connections[client_id]
            logger.info("websocket.manager.unregistered", message="注销连接", client_id=client_id, total_connections=len(self._connections))
    
    def get_handler(self, client_id: str) -> Optional[WebSocketHandler]:
        """获取处理器"""
        return self._connections.get(client_id)
    
    def list_connections(self) -> list[str]:
        """列出所有连接"""
        return list(self._connections.keys())


# 全局 WebSocket 管理器
websocket_manager = WebSocketManager()


async def websocket_endpoint(websocket: WebSocket, client_id: Optional[str] = None):
    """
    WebSocket 端点
    
    Args:
        websocket: WebSocket 连接
        client_id: 客户端 ID（可选）
    """
    await websocket.accept()
    
    # 生成客户端 ID
    if not client_id:
        import uuid
        client_id = str(uuid.uuid4())
    
    # 创建处理器
    handler = WebSocketHandler(websocket)
    handler.client_id = client_id
    
    # 注册连接
    websocket_manager.register(client_id, handler)
    
    try:
        # 发送欢迎消息
        welcome_message = create_message(
            MessageType.PONG,
            {"message": "Connected", "client_id": client_id},
        )
        await handler.send_message(welcome_message)
        
        # 消息循环
        while True:
            try:
                # 接收消息
                message = await websocket.receive_text()
                
                # 处理消息
                response = await handler.handle_message(message)
                
                # 发送响应（如果有）
                if response:
                    await handler.send_message(response)
            
            except WebSocketDisconnect:
                logger.info("websocket.endpoint.disconnect", message="客户端断开连接", client_id=client_id)
                break
            except Exception as e:
                logger.error("websocket.endpoint.error", message="处理消息失败", client_id=client_id, error=str(e), exc_info=True)
                # 发送错误消息
                error_message = create_message(
                    MessageType.ERROR,
                    {"error": f"处理消息失败: {str(e)}"},
                )
                try:
                    await handler.send_message(error_message)
                except:
                    pass
    
    finally:
        # 注销连接
        websocket_manager.unregister(client_id)
        logger.info("websocket.endpoint.closed", message="连接已关闭", client_id=client_id)

