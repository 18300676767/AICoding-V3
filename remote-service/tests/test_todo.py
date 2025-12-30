"""
Todos 模块测试
测试数据模型、内存管理、Markdown 解析等核心功能
"""

import pytest
from datetime import datetime

from backend.src.modules.todo.models import Todo, TodoList, TodoStatus
from backend.src.modules.todo.manager import get_todo_manager, TodoManager
from backend.src.modules.todo.parser import parse_todos_from_markdown


def test_todo_model():
    """测试 Todo 数据模型"""
    todo = Todo(
        id="task-1",
        content="读取文件内容",
        status=TodoStatus.PENDING,
        depends_on=[],
    )
    assert todo.id == "task-1"
    assert todo.content == "读取文件内容"
    assert todo.status == TodoStatus.PENDING
    assert todo.depends_on == []


def test_todo_list_model():
    """测试 TodoList 数据模型"""
    todos = [
        Todo(id="task-1", content="任务1", status=TodoStatus.PENDING),
        Todo(id="task-2", content="任务2", status=TodoStatus.PENDING),
    ]
    todo_list = TodoList(session_id="session-123", todos=todos)
    assert todo_list.session_id == "session-123"
    assert len(todo_list.todos) == 2


def test_todo_manager_create():
    """测试 TodoManager 创建 todos"""
    manager = TodoManager()
    todos = [
        Todo(id="task-1", content="任务1", status=TodoStatus.PENDING),
        Todo(id="task-2", content="任务2", status=TodoStatus.PENDING),
    ]
    todo_list = manager.create_todos("session-123", todos)
    assert todo_list.session_id == "session-123"
    assert len(todo_list.todos) == 2


def test_todo_manager_get():
    """测试 TodoManager 获取 todos"""
    manager = TodoManager()
    todos = [
        Todo(id="task-1", content="任务1", status=TodoStatus.PENDING),
    ]
    manager.create_todos("session-123", todos)
    
    todo_list = manager.get_todos("session-123")
    assert todo_list is not None
    assert len(todo_list.todos) == 1
    
    todo = manager.get_todo("session-123", "task-1")
    assert todo is not None
    assert todo.id == "task-1"


def test_todo_manager_update_status():
    """测试 TodoManager 更新状态"""
    manager = TodoManager()
    todos = [
        Todo(id="task-1", content="任务1", status=TodoStatus.PENDING),
    ]
    manager.create_todos("session-123", todos)
    
    success = manager.update_todo_status("session-123", "task-1", TodoStatus.COMPLETED)
    assert success is True
    
    todo = manager.get_todo("session-123", "task-1")
    assert todo.status == TodoStatus.COMPLETED
    assert todo.completed_at is not None


def test_todo_manager_clear():
    """测试 TodoManager 清理 todos"""
    manager = TodoManager()
    todos = [
        Todo(id="task-1", content="任务1", status=TodoStatus.PENDING),
    ]
    manager.create_todos("session-123", todos)
    
    success = manager.clear_todos("session-123")
    assert success is True
    
    todo_list = manager.get_todos("session-123")
    assert todo_list is None


def test_todo_manager_cancel_all():
    """测试 TodoManager 取消所有 todos"""
    manager = TodoManager()
    todos = [
        Todo(id="task-1", content="任务1", status=TodoStatus.PENDING),
        Todo(id="task-2", content="任务2", status=TodoStatus.IN_PROGRESS),
    ]
    manager.create_todos("session-123", todos)
    
    count = manager.cancel_all_todos("session-123")
    assert count == 2
    
    todo_list = manager.get_todos("session-123")
    assert all(todo.status == TodoStatus.CANCELLED for todo in todo_list.todos)


def test_parse_todos_from_markdown():
    """测试 Markdown 解析器"""
    content = """
##startTodos##
- [ ] task-1: 读取文件内容
- [ ] task-2: 生成代码 (depends: task-1)
- [x] task-3: 应用代码变更 (depends: task-2)
##endTodos##
"""
    todos = parse_todos_from_markdown(content)
    assert todos is not None
    assert len(todos) == 3
    assert todos[0].id == "task-1"
    assert todos[0].status == TodoStatus.PENDING
    assert todos[1].depends_on == ["task-1"]
    assert todos[2].status == TodoStatus.COMPLETED


def test_parse_todos_no_marker():
    """测试解析没有标记的文本"""
    content = "这是普通文本，没有 todos"
    todos = parse_todos_from_markdown(content)
    assert todos is None


def test_parse_todos_invalid_format():
    """测试解析无效格式"""
    content = """
##startTodos##
- 无效格式
##endTodos##
"""
    todos = parse_todos_from_markdown(content)
    assert todos == []


def test_get_todo_manager_singleton():
    """测试 TodoManager 单例模式"""
    manager1 = get_todo_manager()
    manager2 = get_todo_manager()
    assert manager1 is manager2

