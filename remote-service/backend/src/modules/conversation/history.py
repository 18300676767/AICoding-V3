"""
对话历史管理
存储和管理对话历史记录
"""

from datetime import datetime
from typing import Optional

from backend.src.logger import get_logger
from backend.src.modules.message.models import ChatMessage
from storage.redis.src.modules.state import StateStore

logger = get_logger(__name__)


class ConversationHistory:
    """对话历史"""

    def __init__(self, session_id: str):
        """
        初始化对话历史

        Args:
            session_id: 会话 ID
        """
        self.session_id = session_id
        self.messages: list[ChatMessage] = []
        self.max_length = 50  # 最大历史记录数

    def add_message(self, message: ChatMessage) -> None:
        """
        添加消息

        Args:
            message: 消息对象
        """
        self.messages.append(message)
        # 限制历史记录长度
        if len(self.messages) > self.max_length:
            self.messages = self.messages[-self.max_length :]

    def get_messages(
        self, limit: Optional[int] = None, role: Optional[str] = None
    ) -> list[ChatMessage]:
        """
        获取消息列表

        Args:
            limit: 限制数量
            role: 角色过滤（user/assistant/system）

        Returns:
            消息列表
        """
        messages = self.messages
        if role:
            messages = [m for m in messages if m.role == role]
        if limit:
            messages = messages[-limit:]
        return messages

    def to_dict(self) -> dict:
        """转换为字典"""
        return {
            "session_id": self.session_id,
            "messages": [m.model_dump() for m in self.messages],
        }

    @classmethod
    def from_dict(cls, data: dict) -> "ConversationHistory":
        """从字典创建"""
        history = cls(data["session_id"])
        for msg_data in data.get("messages", []):
            history.messages.append(ChatMessage(**msg_data))
        return history


class HistoryManager:
    """历史管理器"""

    def __init__(self, ttl: int = 86400 * 7):  # 默认7天
        """
        初始化历史管理器

        Args:
            ttl: 历史记录过期时间（秒）
        """
        self.state_store = StateStore(key_prefix="history:")
        self.ttl = ttl

    async def get_history(
        self, session_id: str
    ) -> Optional[ConversationHistory]:
        """
        获取对话历史

        Args:
            session_id: 会话 ID

        Returns:
            对话历史对象，如果不存在则返回 None
        """
        data = await self.state_store.get(session_id)
        if data is None:
            return ConversationHistory(session_id)

        try:
            return ConversationHistory.from_dict(data)
        except Exception as e:
            logger.error("history.load.error", message=str(e), exc_info=True)
            return ConversationHistory(session_id)

    async def save_history(self, history: ConversationHistory) -> None:
        """
        保存对话历史

        Args:
            history: 对话历史对象
        """
        try:
            await self.state_store.set(
                history.session_id, history.to_dict(), ttl=self.ttl
            )
        except Exception as e:
            # Redis 不可用时，记录警告但继续执行
            logger.warn(
                "history.save.error",
                message=f"历史记录保存失败（Redis 可能不可用）: {e}",
                session_id=history.session_id,
            )

    async def add_message(
        self, session_id: str, message: ChatMessage
    ) -> None:
        """
        添加消息到历史记录

        Args:
            session_id: 会话 ID
            message: 消息对象
        """
        history = await self.get_history(session_id)
        history.add_message(message)
        await self.save_history(history)

    async def clear_history(self, session_id: str) -> None:
        """
        清空对话历史

        Args:
            session_id: 会话 ID
        """
        await self.state_store.delete(session_id)
        logger.info("history.cleared", message=f"清空对话历史: {session_id}", session_id=session_id)

