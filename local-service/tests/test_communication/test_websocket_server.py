"""
WebSocket 服务器测试
"""

import pytest
from unittest.mock import AsyncMock, MagicMock

from src.modules.communication.websocket.server import WebSocketManager, websocket_manager


def test_websocket_manager_singleton():
    """测试 WebSocket 管理器单例"""
    manager1 = WebSocketManager()
    manager2 = WebSocketManager()
    
    assert manager1 is manager2
    assert manager1 is websocket_manager


def test_register_connection():
    """测试注册连接"""
    manager = WebSocketManager()
    manager._connections.clear()
    
    handler = MagicMock()
    manager.register("test_client", handler)
    
    assert "test_client" in manager._connections
    assert manager._connections["test_client"] is handler


def test_unregister_connection():
    """测试注销连接"""
    manager = WebSocketManager()
    manager._connections.clear()
    
    handler = MagicMock()
    manager.register("test_client", handler)
    manager.unregister("test_client")
    
    assert "test_client" not in manager._connections


def test_get_handler():
    """测试获取处理器"""
    manager = WebSocketManager()
    manager._connections.clear()
    
    handler = MagicMock()
    manager.register("test_client", handler)
    
    retrieved = manager.get_handler("test_client")
    assert retrieved is handler
    
    assert manager.get_handler("nonexistent") is None


def test_list_connections():
    """测试列出连接"""
    manager = WebSocketManager()
    manager._connections.clear()
    
    handler1 = MagicMock()
    handler2 = MagicMock()
    manager.register("client1", handler1)
    manager.register("client2", handler2)
    
    connections = manager.list_connections()
    assert len(connections) == 2
    assert "client1" in connections
    assert "client2" in connections

