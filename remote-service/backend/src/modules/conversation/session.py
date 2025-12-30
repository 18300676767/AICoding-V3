"""
会话管理
使用 Redis 存储会话状态
"""

from datetime import datetime, timedelta
from typing import Optional

from backend.src.logger import get_logger
from storage.redis.src.modules.state import StateStore

logger = get_logger(__name__)


class ConversationSession:
    """对话会话"""

    def __init__(
        self,
        session_id: str,
        user_id: Optional[str] = None,
        workspace_root: Optional[str] = None,
    ):
        """
        初始化会话

        Args:
            session_id: 会话 ID
            user_id: 用户 ID
            workspace_root: 工作区根目录
        """
        self.session_id = session_id
        self.user_id = user_id
        self.workspace_root = workspace_root
        self.created_at = datetime.now()
        self.updated_at = datetime.now()
        self.message_count = 0
        self.intent: Optional[str] = None
        self.trace_id: Optional[str] = None

    def to_dict(self) -> dict:
        """转换为字典"""
        return {
            "session_id": self.session_id,
            "user_id": self.user_id,
            "workspace_root": self.workspace_root,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "message_count": self.message_count,
            "intent": self.intent,
            "trace_id": self.trace_id,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "ConversationSession":
        """从字典创建"""
        session = cls(
            session_id=data["session_id"],
            user_id=data.get("user_id"),
            workspace_root=data.get("workspace_root"),
        )
        if "created_at" in data:
            session.created_at = datetime.fromisoformat(data["created_at"])
        if "updated_at" in data:
            session.updated_at = datetime.fromisoformat(data["updated_at"])
        session.message_count = data.get("message_count", 0)
        session.intent = data.get("intent")
        session.trace_id = data.get("trace_id")
        return session


class SessionManager:
    """会话管理器"""

    def __init__(self, ttl: int = 86400 * 7):  # 默认7天
        """
        初始化会话管理器

        Args:
            ttl: 会话过期时间（秒）
        """
        self.state_store = StateStore(key_prefix="session:")
        self.ttl = ttl

    async def create_session(
        self,
        session_id: str,
        user_id: Optional[str] = None,
        workspace_root: Optional[str] = None,
    ) -> ConversationSession:
        """
        创建会话

        Args:
            session_id: 会话 ID
            user_id: 用户 ID
            workspace_root: 工作区根目录

        Returns:
            会话对象
        """
        session = ConversationSession(session_id, user_id, workspace_root)
        await self.save_session(session)
        logger.info("session.created", message=f"创建会话: {session_id}", session_id=session_id)
        return session

    async def get_session(self, session_id: str) -> Optional[ConversationSession]:
        """
        获取会话

        Args:
            session_id: 会话 ID

        Returns:
            会话对象，如果不存在则返回 None
        """
        data = await self.state_store.get(session_id)
        if data is None:
            return None

        try:
            return ConversationSession.from_dict(data)
        except Exception as e:
            logger.error("session.load.error", message=str(e), exc_info=True)
            return None

    async def save_session(self, session: ConversationSession) -> None:
        """
        保存会话

        Args:
            session: 会话对象
        """
        session.updated_at = datetime.now()
        try:
            await self.state_store.set(
                session.session_id, session.to_dict(), ttl=self.ttl
            )
        except Exception as e:
            # Redis 不可用时，记录警告但继续执行
            logger.warn(
                "session.save.error",
                message=f"会话保存失败（Redis 可能不可用）: {e}",
                session_id=session.session_id,
            )

    async def update_session(
        self, session_id: str, **kwargs
    ) -> Optional[ConversationSession]:
        """
        更新会话

        Args:
            session_id: 会话 ID
            **kwargs: 要更新的字段

        Returns:
            更新后的会话对象
        """
        session = await self.get_session(session_id)
        if session is None:
            return None

        for key, value in kwargs.items():
            if hasattr(session, key):
                setattr(session, key, value)

        await self.save_session(session)
        return session

    async def delete_session(self, session_id: str) -> None:
        """
        删除会话

        Args:
            session_id: 会话 ID
        """
        await self.state_store.delete(session_id)
        logger.info("session.deleted", message=f"删除会话: {session_id}", session_id=session_id)

