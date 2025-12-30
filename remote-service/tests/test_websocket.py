"""
WebSocket 模块测试
测试连接管理、消息处理等核心功能
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime

from fastapi import WebSocket
from backend.src.modules.websocket.connection import get_websocket_manager, WebSocketManager
from backend.src.modules.websocket.handler import WebSocketMessageHandler
from backend.src.modules.todo.manager import get_todo_manager
from backend.src.modules.todo.models import Todo, TodoStatus


@pytest.fixture
def mock_websocket():
    """创建模拟 WebSocket"""
    ws = MagicMock(spec=WebSocket)
    ws.accept = AsyncMock()
    ws.close = AsyncMock()
    ws.send_json = AsyncMock()
    ws.receive_json = AsyncMock()
    return ws


@pytest.mark.asyncio
async def test_websocket_manager_connect(mock_websocket):
    """测试 WebSocket 连接"""
    manager = WebSocketManager()
    success = await manager.connect(mock_websocket, "session-123")
    assert success is True
    assert manager.has_connection("session-123") is True
    mock_websocket.accept.assert_called_once()


@pytest.mark.asyncio
async def test_websocket_manager_send_message(mock_websocket):
    """测试发送消息"""
    manager = WebSocketManager()
    await manager.connect(mock_websocket, "session-123")
    
    message = {"type": "test", "data": {}}
    success = await manager.send_message("session-123", message)
    assert success is True
    mock_websocket.send_json.assert_called_once_with(message)


@pytest.mark.asyncio
async def test_websocket_manager_disconnect(mock_websocket):
    """测试断开连接"""
    manager = WebSocketManager()
    await manager.connect(mock_websocket, "session-123")
    
    success = await manager.disconnect("session-123")
    assert success is True
    assert manager.has_connection("session-123") is False
    mock_websocket.close.assert_called_once()


@pytest.mark.asyncio
async def test_websocket_handler_todo_execute():
    """测试处理 todo-执行 请求"""
    handler = WebSocketMessageHandler()
    todo_manager = get_todo_manager()
    
    # 创建测试 todo
    todos = [Todo(id="task-1", content="任务1", status=TodoStatus.PENDING)]
    todo_manager.create_todos("session-123", todos)
    
    message = {
        "type": "todo-执行",
        "data": {"task_id": "task-1"},
    }
    
    with patch.object(handler.ws_manager, "send_message", new_callable=AsyncMock) as mock_send:
        response = await handler.handle_message(None, "session-123", message)
        
        assert response["type"] == "todo-执行-确认"
        assert response["data"]["task_id"] == "task-1"
        assert response["data"]["status"] == "in_progress"
        
        # 验证状态已更新
        todo = todo_manager.get_todo("session-123", "task-1")
        assert todo.status == TodoStatus.IN_PROGRESS


@pytest.mark.asyncio
async def test_websocket_handler_todo_cancel():
    """测试处理 todo-取消 请求"""
    handler = WebSocketMessageHandler()
    todo_manager = get_todo_manager()
    
    # 创建测试 todo
    todos = [Todo(id="task-1", content="任务1", status=TodoStatus.PENDING)]
    todo_manager.create_todos("session-123", todos)
    
    message = {
        "type": "todo-取消",
        "data": {"task_id": "task-1", "reason": "用户取消"},
    }
    
    with patch.object(handler.ws_manager, "send_message", new_callable=AsyncMock) as mock_send:
        response = await handler.handle_message(None, "session-123", message)
        
        assert response["type"] == "todo-取消-确认"
        assert response["data"]["task_id"] == "task-1"
        assert response["data"]["status"] == "cancelled"
        
        # 验证状态已更新
        todo = todo_manager.get_todo("session-123", "task-1")
        assert todo.status == TodoStatus.CANCELLED


@pytest.mark.asyncio
async def test_websocket_handler_session_cancel():
    """测试处理 session-取消 请求"""
    handler = WebSocketMessageHandler()
    todo_manager = get_todo_manager()
    
    # 创建测试 todos
    todos = [
        Todo(id="task-1", content="任务1", status=TodoStatus.PENDING),
        Todo(id="task-2", content="任务2", status=TodoStatus.IN_PROGRESS),
    ]
    todo_manager.create_todos("session-123", todos)
    
    message = {
        "type": "session-取消",
        "data": {"reason": "用户取消会话"},
    }
    
    response = await handler.handle_message(None, "session-123", message)
    
    assert response["type"] == "session-取消-确认"
    assert response["data"]["status"] == "cancelled"
    assert len(response["data"]["cancelled_tasks"]) == 2


@pytest.mark.asyncio
async def test_websocket_handler_ping():
    """测试处理 ping 消息"""
    handler = WebSocketMessageHandler()
    message = {"type": "ping", "data": {}}
    
    response = await handler.handle_message(None, "session-123", message)
    assert response["type"] == "pong"


@pytest.mark.asyncio
async def test_websocket_handler_unknown_type():
    """测试处理未知消息类型"""
    handler = WebSocketMessageHandler()
    message = {"type": "unknown", "data": {}}
    
    response = await handler.handle_message(None, "session-123", message)
    assert response["type"] == "error"
    assert response["data"]["code"] == "INVALID_MESSAGE"


def test_get_websocket_manager_singleton():
    """测试 WebSocketManager 单例模式"""
    manager1 = get_websocket_manager()
    manager2 = get_websocket_manager()
    assert manager1 is manager2

