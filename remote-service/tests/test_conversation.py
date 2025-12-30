"""
对话管理模块测试
"""

import pytest

from backend.src.modules.conversation.session import (
    SessionManager,
    ConversationSession,
)
from backend.src.modules.conversation.history import (
    HistoryManager,
    ConversationHistory,
)
from backend.src.modules.message.models import ChatMessage


@pytest.mark.asyncio
@pytest.mark.skip(reason="需要 Redis 服务运行")
async def test_session_manager():
    """测试会话管理器"""
    manager = SessionManager()
    session = await manager.create_session(
        "test-session-1", workspace_root="/path/to/workspace"
    )
    assert session.session_id == "test-session-1"

    loaded = await manager.get_session("test-session-1")
    assert loaded is not None
    assert loaded.workspace_root == "/path/to/workspace"

    await manager.delete_session("test-session-1")


@pytest.mark.asyncio
@pytest.mark.skip(reason="需要 Redis 服务运行")
async def test_history_manager():
    """测试历史管理器"""
    manager = HistoryManager()
    session_id = "test-session-1"

    # 添加消息
    await manager.add_message(
        session_id, ChatMessage(role="user", content="Hello")
    )
    await manager.add_message(
        session_id, ChatMessage(role="assistant", content="Hi!")
    )

    # 获取历史
    history = await manager.get_history(session_id)
    assert len(history.messages) == 2
    assert history.messages[0].content == "Hello"
    assert history.messages[1].content == "Hi!"

    await manager.clear_history(session_id)


def test_conversation_history():
    """测试对话历史模型"""
    history = ConversationHistory("test-session")
    history.add_message(ChatMessage(role="user", content="Hello"))
    history.add_message(ChatMessage(role="assistant", content="Hi!"))

    messages = history.get_messages()
    assert len(messages) == 2

    user_messages = history.get_messages(role="user")
    assert len(user_messages) == 1
    assert user_messages[0].content == "Hello"

