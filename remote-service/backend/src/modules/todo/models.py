"""
Todos 数据模型
定义 Todo、TodoStatus、TodoList 等数据结构
"""

from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


class TodoStatus(str, Enum):
    """Todo 状态枚举"""

    PENDING = "pending"  # 未开始
    IN_PROGRESS = "in_progress"  # 进行中
    COMPLETED = "completed"  # 已完成
    CANCELLED = "cancelled"  # 已取消
    FAILED = "failed"  # 失败


class Todo(BaseModel):
    """Todo 数据模型"""

    id: str = Field(..., description="任务 ID（格式：task-1, task-2 等）")
    content: str = Field(..., description="任务描述", min_length=1)
    status: TodoStatus = Field(default=TodoStatus.PENDING, description="任务状态")
    depends_on: list[str] = Field(default_factory=list, description="依赖的任务 ID 列表")
    created_at: datetime = Field(default_factory=datetime.now, description="创建时间")
    completed_at: Optional[datetime] = Field(None, description="完成时间")
    failed_at: Optional[datetime] = Field(None, description="失败时间")
    error: Optional[dict] = Field(None, description="错误信息（失败时）")
    result: Optional[dict] = Field(None, description="执行结果（完成时）")

    class Config:
        use_enum_values = True


class TodoList(BaseModel):
    """Todo 列表数据模型"""

    session_id: str = Field(..., description="会话 ID")
    todos: list[Todo] = Field(default_factory=list, description="任务列表")
    created_at: datetime = Field(default_factory=datetime.now, description="创建时间")
    updated_at: datetime = Field(default_factory=datetime.now, description="更新时间")

