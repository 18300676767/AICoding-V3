"""
工具类型定义
"""

from enum import Enum
from typing import Any, Callable, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field


class ToolCategory(str, Enum):
    """工具类别"""
    FILE_OPERATION = "file_operation"
    CODE_ANALYSIS = "code_analysis"
    CODE_VALIDATION = "code_validation"
    EXECUTION = "execution"
    PROJECT = "project"
    GRAPH = "graph"
    CHAIN = "chain"


class ToolArchitecture(str, Enum):
    """工具架构类型"""
    LOCAL = "local"  # 本地执行
    PROXY = "proxy"  # 代理到 Plugin
    STATIC_ANALYSIS = "static_analysis"  # 静态分析


class ToolDefinition(BaseModel):
    """工具定义"""
    name: str = Field(..., description="工具名称")
    description: str = Field(..., description="工具描述")
    category: ToolCategory = Field(..., description="工具类别")
    architecture: ToolArchitecture = Field(..., description="工具架构类型")
    parameters: Dict[str, Any] = Field(..., description="工具参数定义（JSON Schema）")
    handler: Optional[Callable] = Field(None, description="工具处理函数")
    
    model_config = ConfigDict(arbitrary_types_allowed=True)


class ToolContext(BaseModel):
    """工具执行上下文"""
    workspace_root: str = Field(..., description="工作区根目录")
    user_id: Optional[str] = Field(None, description="用户 ID")
    session_id: Optional[str] = Field(None, description="会话 ID")
    request_id: Optional[str] = Field(None, description="请求 ID")


class ToolResult(BaseModel):
    """工具执行结果"""
    success: bool = Field(..., description="是否成功")
    data: Any = Field(None, description="结果数据")
    error: Optional[str] = Field(None, description="错误信息")
    metadata: Dict[str, Any] = Field(default_factory=dict, description="元数据")

