"""
Todos 内存管理器
负责在内存中管理 todos，按 session_id 组织
"""

from datetime import datetime
from typing import Optional

from backend.src.logger import get_logger

from .models import Todo, TodoList, TodoStatus

logger = get_logger(__name__)


class TodoManager:
    """Todos 内存管理器"""

    def __init__(self):
        """初始化管理器"""
        self._todos: dict[str, TodoList] = {}
        logger.info("todo.manager.initialized", message="Todos 管理器已初始化")

    def create_todos(self, session_id: str, todos: list[Todo]) -> TodoList:
        """
        创建 todos 列表

        Args:
            session_id: 会话 ID
            todos: 任务列表

        Returns:
            TodoList 对象
        """
        todo_list = TodoList(
            session_id=session_id,
            todos=todos,
            created_at=datetime.now(),
            updated_at=datetime.now(),
        )
        self._todos[session_id] = todo_list
        logger.info(
            "todo.manager.created",
            f"为会话 {session_id} 创建了 {len(todos)} 个 todos",
            {"session_id": session_id, "todo_count": len(todos)},
        )
        return todo_list

    def get_todos(self, session_id: str) -> Optional[TodoList]:
        """
        获取会话的 todos 列表

        Args:
            session_id: 会话 ID

        Returns:
            TodoList 对象，如果不存在则返回 None
        """
        return self._todos.get(session_id)

    def get_todo(self, session_id: str, task_id: str) -> Optional[Todo]:
        """
        获取单个 todo

        Args:
            session_id: 会话 ID
            task_id: 任务 ID

        Returns:
            Todo 对象，如果不存在则返回 None
        """
        todo_list = self.get_todos(session_id)
        if not todo_list:
            return None
        for todo in todo_list.todos:
            if todo.id == task_id:
                return todo
        return None

    def update_todo_status(
        self,
        session_id: str,
        task_id: str,
        status: TodoStatus,
        error: Optional[dict] = None,
        result: Optional[dict] = None,
    ) -> bool:
        """
        更新 todo 状态

        Args:
            session_id: 会话 ID
            task_id: 任务 ID
            status: 新状态
            error: 错误信息（失败时）
            result: 执行结果（完成时）

        Returns:
            是否更新成功
        """
        todo = self.get_todo(session_id, task_id)
        if not todo:
            logger.warning(
                "todo.manager.update.not_found",
                f"Todo {task_id} 不存在",
                {"session_id": session_id, "task_id": task_id},
            )
            return False

        todo.status = status
        if status == TodoStatus.COMPLETED:
            todo.completed_at = datetime.now()
            if result:
                todo.result = result
        elif status == TodoStatus.FAILED:
            todo.failed_at = datetime.now()
            if error:
                todo.error = error

        todo_list = self.get_todos(session_id)
        if todo_list:
            todo_list.updated_at = datetime.now()

        logger.info(
            "todo.manager.updated",
            f"Todo {task_id} 状态更新为 {status.value}",
            {"session_id": session_id, "task_id": task_id, "status": status.value},
        )
        return True

    def clear_todos(self, session_id: str) -> bool:
        """
        清理会话的 todos

        Args:
            session_id: 会话 ID

        Returns:
            是否清理成功
        """
        if session_id in self._todos:
            del self._todos[session_id]
            logger.info(
                "todo.manager.cleared",
                f"已清理会话 {session_id} 的 todos",
                {"session_id": session_id},
            )
            return True
        return False

    def cancel_all_todos(self, session_id: str) -> int:
        """
        取消会话的所有 todos

        Args:
            session_id: 会话 ID

        Returns:
            取消的 todo 数量
        """
        todo_list = self.get_todos(session_id)
        if not todo_list:
            return 0

        count = 0
        for todo in todo_list.todos:
            if todo.status in [TodoStatus.PENDING, TodoStatus.IN_PROGRESS]:
                todo.status = TodoStatus.CANCELLED
                count += 1

        if count > 0:
            todo_list.updated_at = datetime.now()
            logger.info(
                "todo.manager.cancelled_all",
                f"已取消会话 {session_id} 的 {count} 个 todos",
                {"session_id": session_id, "cancelled_count": count},
            )

        return count

    def get_all_sessions(self) -> list[str]:
        """
        获取所有有 todos 的会话 ID 列表

        Returns:
            会话 ID 列表
        """
        return list(self._todos.keys())


# 全局单例
_todo_manager: Optional[TodoManager] = None


def get_todo_manager() -> TodoManager:
    """获取全局 TodoManager 实例（单例模式）"""
    global _todo_manager
    if _todo_manager is None:
        _todo_manager = TodoManager()
    return _todo_manager

