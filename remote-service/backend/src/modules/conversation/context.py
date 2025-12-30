"""
上下文拼接
将对话历史、工作区上下文等拼接为完整的上下文
"""

from typing import Optional

from backend.src.logger import get_logger
from backend.src.modules.conversation.history import ConversationHistory, HistoryManager
from backend.src.modules.message.models import ChatMessage

logger = get_logger(__name__)


class ContextBuilder:
    """上下文构建器"""

    def __init__(self, history_manager: HistoryManager):
        """
        初始化上下文构建器

        Args:
            history_manager: 历史管理器
        """
        self.history_manager = history_manager

    async def build_messages(
        self,
        session_id: str,
        user_message: str,
        system_prompt: Optional[str] = None,
        max_history: int = 10,
    ) -> list[dict[str, str]]:
        """
        构建消息列表（用于 LLM API）

        Args:
            session_id: 会话 ID
            user_message: 用户消息
            system_prompt: 系统提示词
            max_history: 最大历史记录数

        Returns:
            消息列表（格式：{"role": "user", "content": "..."}）
        """
        messages: list[dict[str, str]] = []

        # 添加系统提示词
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})

        # 添加历史消息
        history = await self.history_manager.get_history(session_id)
        history_messages = history.get_messages(limit=max_history)

        for msg in history_messages:
            messages.append({"role": msg.role, "content": msg.content})

        # 添加当前用户消息
        messages.append({"role": "user", "content": user_message})

        return messages

    async def build_context_text(
        self,
        session_id: str,
        workspace_context: Optional[str] = None,
        intent_constraint: Optional[str] = None,
        user_profile_context: Optional[str] = None,
        max_history: int = 5,
    ) -> str:
        """
        构建上下文文本（用于提示词）

        Args:
            session_id: 会话 ID
            workspace_context: 工作区上下文
            intent_constraint: 意图约束
            user_profile_context: 用户画像上下文
            max_history: 最大历史记录数

        Returns:
            上下文文本
        """
        parts = []

        # 工作区上下文
        if workspace_context:
            parts.append(f"## 工作区上下文\n{workspace_context}")

        # 意图约束
        if intent_constraint:
            parts.append(f"## 意图约束\n{intent_constraint}")

        # 用户画像上下文
        if user_profile_context:
            parts.append(f"## 用户画像与偏好\n{user_profile_context}")

        # 对话历史
        history = await self.history_manager.get_history(session_id)
        history_messages = history.get_messages(limit=max_history)

        if history_messages:
            parts.append("## 对话历史")
            for msg in history_messages:
                role_name = "用户" if msg.role == "user" else "助手"
                parts.append(f"{role_name}: {msg.content}")

        return "\n\n".join(parts)

