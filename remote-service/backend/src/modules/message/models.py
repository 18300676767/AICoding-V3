"""
消息协议定义（Pydantic Models）
定义所有消息类型的数据结构
"""

from datetime import datetime
from enum import Enum
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator


class MessageRole(str, Enum):
    """消息角色"""

    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"
    TOOL = "tool"


class ChatMessage(BaseModel):
    """聊天消息"""

    role: Literal["user", "assistant", "system", "tool"] = Field(
        ..., description="消息角色"
    )
    content: str = Field(..., description="消息内容", min_length=1)
    name: Optional[str] = Field(None, description="消息发送者名称（tool 角色时使用）")

    @field_validator("content")
    @classmethod
    def validate_content(cls, v: str) -> str:
        """验证消息内容"""
        if not v or not v.strip():
            raise ValueError("消息内容不能为空")
        return v.strip()


class FileContext(BaseModel):
    """文件上下文（用于 CodeGen/Modify 场景）"""

    path: str = Field(..., description="文件路径（相对路径）", min_length=1)
    content: str = Field(..., description="文件内容")
    mtime: Optional[str] = Field(None, description="文件修改时间")
    hash: Optional[str] = Field(None, description="文件哈希值")

    @field_validator("path")
    @classmethod
    def validate_path(cls, v: str) -> str:
        """验证文件路径"""
        if not v or not v.strip():
            raise ValueError("文件路径不能为空")
        # 禁止路径遍历
        if ".." in v or v.startswith("/"):
            raise ValueError("文件路径必须是相对路径，不能包含 .. 或绝对路径")
        return v.strip()

    @field_validator("content")
    @classmethod
    def validate_content(cls, v: str) -> str:
        """验证文件内容"""
        if not v:
            raise ValueError("文件内容不能为空")
        return v


class ToolCall(BaseModel):
    """工具调用定义"""

    id: str = Field(..., description="工具调用 ID")
    type: Literal["function"] = Field(default="function", description="工具调用类型")
    function: dict[str, Any] = Field(
        ..., description="函数调用信息，包含 name 和 arguments"
    )

    @field_validator("function")
    @classmethod
    def validate_function(cls, v: dict[str, Any]) -> dict[str, Any]:
        """验证函数调用信息"""
        if "name" not in v:
            raise ValueError("工具调用必须包含 name 字段")
        if "arguments" not in v:
            raise ValueError("工具调用必须包含 arguments 字段")
        return v


class ChatRequest(BaseModel):
    """聊天请求"""

    message: str = Field(..., description="用户消息", min_length=1)
    history: Optional[list[ChatMessage]] = Field(
        default=None, description="对话历史"
    )
    model: Optional[str] = Field(None, description="LLM 模型名称")
    trace_id: Optional[str] = Field(None, alias="traceId", description="追踪 ID")
    workspace_root: Optional[str] = Field(
        None, alias="workspaceRoot", description="工作区根目录"
    )
    open_files: Optional[list[str]] = Field(
        None, alias="openFiles", description="当前打开的文件列表"
    )
    files: Optional[list[FileContext]] = Field(
        None, description="提供的文件上下文（用于 CodeGen/Modify）"
    )
    prompt: Optional[str] = Field(None, description="提示词 ID 或模式")
    mode: Optional[str] = Field(None, description="模式（兼容字段）")
    stream: bool = Field(default=False, description="是否流式响应")
    temperature: Optional[float] = Field(
        None, description="温度参数", ge=0.0, le=2.0
    )
    max_tokens: Optional[int] = Field(None, description="最大 token 数", gt=0)

    @field_validator("message")
    @classmethod
    def validate_message(cls, v: str) -> str:
        """验证用户消息"""
        if not v or not v.strip():
            raise ValueError("用户消息不能为空")
        return v.strip()

    @field_validator("history")
    @classmethod
    def validate_history(cls, v: Optional[list[ChatMessage]]) -> Optional[list[ChatMessage]]:
        """验证对话历史"""
        if v is None:
            return None
        if not isinstance(v, list):
            raise ValueError("对话历史必须是列表")
        # 验证每个消息
        for msg in v:
            if not isinstance(msg, (ChatMessage, dict)):
                raise ValueError("对话历史中的消息格式不正确")
            if isinstance(msg, dict):
                # 尝试转换为 ChatMessage
                ChatMessage(**msg)
        return v

    @field_validator("files")
    @classmethod
    def validate_files(cls, v: Optional[list[FileContext]]) -> Optional[list[FileContext]]:
        """验证文件上下文"""
        if v is None:
            return None
        if not isinstance(v, list):
            raise ValueError("文件上下文必须是列表")
        # 验证每个文件
        for file in v:
            if not isinstance(file, (FileContext, dict)):
                raise ValueError("文件上下文格式不正确")
            if isinstance(file, dict):
                # 尝试转换为 FileContext
                FileContext(**file)
        return v

    model_config = {"populate_by_name": True}  # 允许使用别名


class ChatResponse(BaseModel):
    """聊天响应"""

    message: str = Field(..., description="LLM 响应消息")
    model: Optional[str] = Field(None, description="使用的模型")
    done: bool = Field(default=True, description="是否完成")
    trace_id: Optional[str] = Field(None, alias="traceId", description="追踪 ID")
    tool_calls: Optional[list[ToolCall]] = Field(
        None, alias="toolCalls", description="工具调用列表"
    )
    created_at: Optional[datetime] = Field(
        default_factory=datetime.now, description="创建时间"
    )

    model_config = {"populate_by_name": True}


class ToolCallRequest(BaseModel):
    """工具调用请求"""

    tool_name: str = Field(..., alias="toolName", description="工具名称")
    parameters: dict[str, Any] = Field(..., description="工具参数")
    trace_id: Optional[str] = Field(None, alias="traceId", description="追踪 ID")
    workspace_root: Optional[str] = Field(
        None, alias="workspaceRoot", description="工作区根目录"
    )

    model_config = {"populate_by_name": True}


class ToolCallResponse(BaseModel):
    """工具调用响应"""

    success: bool = Field(..., description="是否成功")
    result: Optional[Any] = Field(None, description="工具执行结果")
    error: Optional[str] = Field(None, description="错误信息")
    trace_id: Optional[str] = Field(None, alias="traceId", description="追踪 ID")

    model_config = {"populate_by_name": True}


class ErrorResponse(BaseModel):
    """错误响应"""

    code: str = Field(..., description="错误代码")
    message: str = Field(..., description="错误消息")
    trace_id: Optional[str] = Field(None, alias="traceId", description="追踪 ID")
    details: Optional[dict[str, Any]] = Field(None, description="错误详情")

    model_config = {"populate_by_name": True}

