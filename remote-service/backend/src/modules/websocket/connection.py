"""
WebSocket 连接管理器
管理 WebSocket 连接池，按 session_id 组织
"""

from typing import Optional

from fastapi import WebSocket, WebSocketDisconnect
from backend.src.logger import get_logger

logger = get_logger(__name__)


class WebSocketManager:
    """WebSocket 连接管理器"""

    def __init__(self):
        """初始化管理器"""
        self._connections: dict[str, WebSocket] = {}
        logger.info("websocket.manager.initialized", message="WebSocket 管理器已初始化")

    async def connect(self, websocket: WebSocket, session_id: str) -> bool:
        """
        建立 WebSocket 连接

        Args:
            websocket: WebSocket 连接对象
            session_id: 会话 ID

        Returns:
            是否连接成功
        """
        try:
            await websocket.accept()
            self._connections[session_id] = websocket
            logger.info(
                "websocket.manager.connected",
                f"WebSocket 连接已建立: {session_id}",
                {"session_id": session_id},
            )
            return True
        except Exception as e:
            logger.error(
                "websocket.manager.connect.failed",
                f"WebSocket 连接失败: {e}",
                {"session_id": session_id},
                exc_info=True,
            )
            return False

    async def disconnect(self, session_id: str) -> bool:
        """
        断开 WebSocket 连接

        Args:
            session_id: 会话 ID

        Returns:
            是否断开成功
        """
        if session_id not in self._connections:
            return False

        try:
            websocket = self._connections[session_id]
            await websocket.close()
            del self._connections[session_id]
            logger.info(
                "websocket.manager.disconnected",
                f"WebSocket 连接已断开: {session_id}",
                {"session_id": session_id},
            )
            return True
        except Exception as e:
            logger.error(
                "websocket.manager.disconnect.failed",
                f"WebSocket 断开失败: {e}",
                {"session_id": session_id},
                exc_info=True,
            )
            # 即使关闭失败，也从连接池中移除
            if session_id in self._connections:
                del self._connections[session_id]
            return False

    async def send_message(self, session_id: str, message: dict) -> bool:
        """
        发送消息到指定会话

        Args:
            session_id: 会话 ID
            message: 消息字典

        Returns:
            是否发送成功
        """
        if session_id not in self._connections:
            logger.warning(
                "websocket.manager.send.not_found",
                f"WebSocket 连接不存在: {session_id}",
                {"session_id": session_id},
            )
            return False

        try:
            websocket = self._connections[session_id]
            await websocket.send_json(message)
            logger.debug(
                "websocket.manager.sent",
                f"消息已发送: {session_id}",
                {"session_id": session_id, "message_type": message.get("type")},
            )
            return True
        except WebSocketDisconnect:
            logger.warning(
                "websocket.manager.send.disconnected",
                f"WebSocket 连接已断开: {session_id}",
                {"session_id": session_id},
            )
            # 清理连接
            if session_id in self._connections:
                del self._connections[session_id]
            return False
        except Exception as e:
            logger.error(
                "websocket.manager.send.failed",
                f"发送消息失败: {e}",
                {"session_id": session_id},
                exc_info=True,
            )
            return False

    def has_connection(self, session_id: str) -> bool:
        """
        检查是否有连接

        Args:
            session_id: 会话 ID

        Returns:
            是否有连接
        """
        return session_id in self._connections

    def get_connection(self, session_id: str) -> Optional[WebSocket]:
        """
        获取连接对象

        Args:
            session_id: 会话 ID

        Returns:
            WebSocket 连接对象，如果不存在则返回 None
        """
        return self._connections.get(session_id)

    def get_all_sessions(self) -> list[str]:
        """
        获取所有连接的会话 ID 列表

        Returns:
            会话 ID 列表
        """
        return list(self._connections.keys())


# 全局单例
_websocket_manager: Optional[WebSocketManager] = None


def get_websocket_manager() -> WebSocketManager:
    """获取全局 WebSocketManager 实例（单例模式）"""
    global _websocket_manager
    if _websocket_manager is None:
        _websocket_manager = WebSocketManager()
    return _websocket_manager

