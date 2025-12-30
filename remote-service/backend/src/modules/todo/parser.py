"""
Todos Markdown 解析器
解析 ##startTodos## ... ##endTodos## 格式，提取任务列表
"""

import re
from typing import Optional

from backend.src.logger import get_logger

from .models import Todo, TodoStatus

logger = get_logger(__name__)

# 正则表达式模式
TODO_START_MARKER = r"^##startTodos##\s*$"
TODO_END_MARKER = r"^##endTodos##\s*$"
TODO_ITEM_PATTERN = r"^-\s+\[([\s~x\-])\]\s+(task-\d+):\s+(.+?)(?:\s+\(depends:\s*(.+?)\))?\s*$"


def parse_todos_from_markdown(content: str) -> Optional[list[Todo]]:
    """
    从 Markdown 格式的文本中解析 todos

    Args:
        content: 包含 todos 的文本内容

    Returns:
        Todo 列表，如果未找到 todos 则返回 None
    """
    lines = content.split("\n")
    todos: list[Todo] = []
    in_todos_block = False
    todo_lines: list[str] = []
    found_todos_block = False

    # 查找 todos 块
    for line in lines:
        if re.match(TODO_START_MARKER, line, re.MULTILINE):
            in_todos_block = True
            todo_lines = []
            continue
        elif re.match(TODO_END_MARKER, line, re.MULTILINE):
            if in_todos_block:
                # 标记找到了 todos 块
                found_todos_block = True
                # 解析 todo_lines
                parsed = _parse_todo_lines(todo_lines)
                todos.extend(parsed)
                in_todos_block = False
                todo_lines = []
            continue
        elif in_todos_block:
            todo_lines.append(line)

    # 如果没有找到 todos 块，返回 None
    if not found_todos_block:
        return None

    # 如果找到了 todos 块但解析后没有有效 todos，返回空列表
    if todos:
        logger.info(
            "todo.parser.parsed",
            todo_count=len(todos),
        )
    return todos


def _parse_todo_lines(lines: list[str]) -> list[Todo]:
    """
    解析 todo 行列表

    Args:
        lines: todo 行列表

    Returns:
        Todo 列表
    """
    todos: list[Todo] = []

    for line in lines:
        line = line.strip()
        if not line:
            continue

        match = re.match(TODO_ITEM_PATTERN, line)
        if not match:
            logger.warning("todo.parser.invalid_line", line=line)
            continue

        status_marker = match.group(1)
        task_id = match.group(2)
        content = match.group(3).strip()
        depends_str = match.group(4)

        # 解析状态
        status = _parse_status(status_marker)

        # 解析依赖
        depends_on: list[str] = []
        if depends_str:
            depends_on = [dep.strip() for dep in depends_str.split(",") if dep.strip()]

        todo = Todo(
            id=task_id,
            content=content,
            status=status,
            depends_on=depends_on,
        )
        todos.append(todo)

    return todos


def _parse_status(marker: str) -> TodoStatus:
    """
    解析状态标记

    Args:
        marker: 状态标记（[ ]、[~]、[x]、[-]）

    Returns:
        TodoStatus 枚举值
    """
    marker = marker.strip()
    if marker == " ":
        return TodoStatus.PENDING
    elif marker == "~":
        return TodoStatus.IN_PROGRESS
    elif marker == "x":
        return TodoStatus.COMPLETED
    elif marker == "-":
        return TodoStatus.CANCELLED
    else:
        return TodoStatus.PENDING

