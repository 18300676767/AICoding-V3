"""
WebSocket 消息处理器
处理各种 WebSocket 消息类型
"""

from datetime import datetime
from typing import Optional

from fastapi import WebSocket
from backend.src.logger import get_logger
from backend.src.modules.todo.manager import get_todo_manager
from backend.src.modules.todo.models import TodoStatus
from backend.src.modules.websocket.connection import get_websocket_manager

logger = get_logger(__name__)


class WebSocketMessageHandler:
    """WebSocket 消息处理器"""

    def __init__(self):
        """初始化处理器"""
        self.todo_manager = get_todo_manager()
        self.ws_manager = get_websocket_manager()

    async def handle_message(self, websocket: WebSocket, session_id: str, message: dict) -> dict:
        """
        处理 WebSocket 消息

        Args:
            websocket: WebSocket 连接对象
            session_id: 会话 ID
            message: 消息字典

        Returns:
            响应消息字典
        """
        msg_type = message.get("type")
        data = message.get("data", {})

        logger.info(
            "websocket.handler.message.received",
            f"收到 WebSocket 消息: {msg_type}",
            {"session_id": session_id, "message_type": msg_type},
        )

        try:
            if msg_type == "todo-执行":
                return await self._handle_todo_execute(session_id, data)
            elif msg_type == "todo-取消":
                return await self._handle_todo_cancel(session_id, data)
            elif msg_type == "session-取消":
                return await self._handle_session_cancel(session_id, data)
            elif msg_type == "ping":
                return self._handle_ping()
            else:
                logger.warning(
                    "websocket.handler.unknown_type",
                    f"未知的消息类型: {msg_type}",
                    {"session_id": session_id, "message_type": msg_type},
                )
                return self._create_error_response("INVALID_MESSAGE", f"未知的消息类型: {msg_type}")
        except Exception as e:
            logger.error(
                "websocket.handler.error",
                f"处理消息时出错: {e}",
                {"session_id": session_id, "message_type": msg_type},
                exc_info=True,
            )
            return self._create_error_response("INTERNAL_ERROR", str(e))

    async def _handle_todo_execute(self, session_id: str, data: dict) -> dict:
        """处理 todo-执行 请求"""
        task_id = data.get("task_id")
        if not task_id:
            return self._create_error_response("INVALID_MESSAGE", "缺少 task_id")

        todo = self.todo_manager.get_todo(session_id, task_id)
        if not todo:
            return self._create_error_response("TASK_NOT_FOUND", f"任务 {task_id} 不存在")

        if todo.status != TodoStatus.PENDING:
            return self._create_error_response(
                "TASK_ALREADY_EXECUTING",
                f"任务 {task_id} 状态为 {todo.status.value}，无法执行",
            )

        # 更新状态为 in_progress
        self.todo_manager.update_todo_status(session_id, task_id, TodoStatus.IN_PROGRESS)

        # 推送状态更新
        await self._send_status_update(session_id, task_id, TodoStatus.IN_PROGRESS)

        # 返回确认消息（包含 stream_url）
        stream_url = f"/api/v1/chat/stream?session_id={session_id}&task_id={task_id}"
        return {
            "type": "todo-执行-确认",
            "data": {
                "session_id": session_id,
                "task_id": task_id,
                "status": "in_progress",
                "stream_url": stream_url,
            },
            "timestamp": datetime.now().isoformat(),
            "session_id": session_id,
        }

    async def _handle_todo_cancel(self, session_id: str, data: dict) -> dict:
        """处理 todo-取消 请求"""
        task_id = data.get("task_id")
        if not task_id:
            return self._create_error_response("INVALID_MESSAGE", "缺少 task_id")

        todo = self.todo_manager.get_todo(session_id, task_id)
        if not todo:
            return self._create_error_response("TASK_NOT_FOUND", f"任务 {task_id} 不存在")

        # 更新状态为 cancelled
        self.todo_manager.update_todo_status(session_id, task_id, TodoStatus.CANCELLED)

        # 推送取消确认
        await self._send_cancel_confirmation(session_id, task_id)

        return {
            "type": "todo-取消-确认",
            "data": {
                "session_id": session_id,
                "task_id": task_id,
                "status": "cancelled",
                "cancelled_at": datetime.now().isoformat(),
            },
            "timestamp": datetime.now().isoformat(),
            "session_id": session_id,
        }

    async def _handle_session_cancel(self, session_id: str, data: dict) -> dict:
        """处理 session-取消 请求"""
        # 取消所有 todos
        cancelled_count = self.todo_manager.cancel_all_todos(session_id)

        # 推送取消确认
        todo_list = self.todo_manager.get_todos(session_id)
        cancelled_tasks = (
            [todo.id for todo in todo_list.todos if todo.status == TodoStatus.CANCELLED]
            if todo_list
            else []
        )

        return {
            "type": "session-取消-确认",
            "data": {
                "session_id": session_id,
                "status": "cancelled",
                "cancelled_at": datetime.now().isoformat(),
                "cancelled_tasks": cancelled_tasks,
            },
            "timestamp": datetime.now().isoformat(),
            "session_id": session_id,
        }

    def _handle_ping(self) -> dict:
        """处理 ping 消息"""
        return {
            "type": "pong",
            "data": {},
            "timestamp": datetime.now().isoformat(),
        }

    async def _send_status_update(self, session_id: str, task_id: str, status: TodoStatus) -> None:
        """发送状态更新消息"""
        message = {
            "type": "todo-task-状态更新",
            "data": {
                "session_id": session_id,
                "task_id": task_id,
                "status": status.value,
                "updated_at": datetime.now().isoformat(),
            },
            "timestamp": datetime.now().isoformat(),
            "session_id": session_id,
        }
        await self.ws_manager.send_message(session_id, message)

    async def _send_cancel_confirmation(self, session_id: str, task_id: str) -> None:
        """发送取消确认消息"""
        message = {
            "type": "todo-取消-确认",
            "data": {
                "session_id": session_id,
                "task_id": task_id,
                "status": "cancelled",
                "cancelled_at": datetime.now().isoformat(),
            },
            "timestamp": datetime.now().isoformat(),
            "session_id": session_id,
        }
        await self.ws_manager.send_message(session_id, message)

    async def send_todo_complete(self, session_id: str, task_id: str, success: bool = True, error: Optional[dict] = None) -> None:
        """
        发送任务完成或失败消息
        
        Args:
            session_id: 会话 ID
            task_id: 任务 ID
            success: 是否成功
            error: 错误信息（失败时）
        """
        if success:
            message = {
                "type": "todo-task-完成",
                "data": {
                    "session_id": session_id,
                    "task_id": task_id,
                    "status": "completed",
                    "completed_at": datetime.now().isoformat(),
                    "result": {"success": True, "message": "任务执行成功"},
                },
                "timestamp": datetime.now().isoformat(),
                "session_id": session_id,
            }
            self.todo_manager.update_todo_status(session_id, task_id, TodoStatus.COMPLETED, result={"success": True})
        else:
            message = {
                "type": "todo-task-失败",
                "data": {
                    "session_id": session_id,
                    "task_id": task_id,
                    "status": "failed",
                    "failed_at": datetime.now().isoformat(),
                    "error": error or {"code": "TASK_EXECUTION_ERROR", "message": "任务执行失败"},
                },
                "timestamp": datetime.now().isoformat(),
                "session_id": session_id,
            }
            self.todo_manager.update_todo_status(session_id, task_id, TodoStatus.FAILED, error=error)
        
        await self.ws_manager.send_message(session_id, message)
        
        # 检查是否所有任务都完成
        todo_list = self.todo_manager.get_todos(session_id)
        if todo_list:
            all_completed = all(
                todo.status in [TodoStatus.COMPLETED, TodoStatus.CANCELLED, TodoStatus.FAILED]
                for todo in todo_list.todos
            )
            if all_completed:
                await self._send_all_complete(session_id, todo_list)
    
    async def _send_all_complete(self, session_id: str, todo_list) -> None:
        """发送所有任务完成消息"""
        completed_count = sum(1 for todo in todo_list.todos if todo.status == TodoStatus.COMPLETED)
        message = {
            "type": "todo-全部完成",
            "data": {
                "session_id": session_id,
                "total_tasks": len(todo_list.todos),
                "completed_tasks": completed_count,
                "completed_at": datetime.now().isoformat(),
            },
            "timestamp": datetime.now().isoformat(),
            "session_id": session_id,
        }
        await self.ws_manager.send_message(session_id, message)

    def _create_error_response(self, code: str, message: str) -> dict:
        """创建错误响应"""
        return {
            "type": "error",
            "data": {
                "code": code,
                "message": message,
                "details": {},
            },
            "timestamp": datetime.now().isoformat(),
        }

