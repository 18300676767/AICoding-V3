"""
WebSocket 协议定义
定义消息格式和协议规范
"""

from enum import Enum
from typing import Any, Dict, Optional

from pydantic import BaseModel, Field


class MessageType(str, Enum):
    """消息类型"""
    # 工具调用相关
    TOOL_REQUEST = "tool_request"  # 工具调用请求
    TOOL_RESPONSE = "tool_response"  # 工具调用响应
    TOOL_STREAM = "tool_stream"  # 工具执行流式输出
    
    # 文件操作相关
    FILE_SAVE = "file_save"  # 保存文件（转发到 Plugin）
    FILE_SAVE_RESPONSE = "file_save_response"  # 保存文件响应
    
    # 状态相关
    PING = "ping"  # 心跳
    PONG = "pong"  # 心跳响应
    ERROR = "error"  # 错误消息


class WebSocketMessage(BaseModel):
    """WebSocket 消息基类"""
    type: MessageType = Field(..., description="消息类型")
    id: Optional[str] = Field(None, description="消息 ID（用于请求-响应匹配）")
    data: Dict[str, Any] = Field(default_factory=dict, description="消息数据")
    timestamp: Optional[float] = Field(None, description="时间戳")


class ToolRequestMessage(BaseModel):
    """工具调用请求消息"""
    tool_name: str = Field(..., description="工具名称")
    parameters: Dict[str, Any] = Field(..., description="工具参数")
    context: Dict[str, Any] = Field(default_factory=dict, description="执行上下文")


class ToolResponseMessage(BaseModel):
    """工具调用响应消息"""
    success: bool = Field(..., description="是否成功")
    data: Any = Field(None, description="结果数据")
    error: Optional[str] = Field(None, description="错误信息")
    metadata: Dict[str, Any] = Field(default_factory=dict, description="元数据")


class FileSaveMessage(BaseModel):
    """文件保存消息（转发到 Plugin）"""
    file_path: str = Field(..., description="文件路径")
    content: str = Field(..., description="文件内容")
    encoding: str = Field("utf-8", description="文件编码")


def create_message(
    msg_type: MessageType,
    data: Dict[str, Any],
    msg_id: Optional[str] = None,
) -> WebSocketMessage:
    """
    创建 WebSocket 消息
    
    Args:
        msg_type: 消息类型
        data: 消息数据
        msg_id: 消息 ID
        
    Returns:
        WebSocket 消息
    """
    import time
    return WebSocketMessage(
        type=msg_type,
        id=msg_id,
        data=data,
        timestamp=time.time(),
    )

