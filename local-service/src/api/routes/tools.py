"""
工具执行 API
"""

from typing import Any, Dict, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ...modules.tools.executor import tool_executor
from ...modules.tools.registry import tool_registry
from ...modules.tools.types import ToolContext

router = APIRouter(prefix="/api/v1/tools", tags=["tools"])


class ToolExecuteRequest(BaseModel):
    """工具执行请求"""
    tool_name: str
    parameters: Dict[str, Any]
    context: Dict[str, Any] = {}


class ToolExecuteResponse(BaseModel):
    """工具执行响应"""
    success: bool
    data: Any = None
    error: Optional[str] = None
    metadata: Dict[str, Any] = {}


@router.post("/execute", response_model=ToolExecuteResponse)
async def execute_tool(request: ToolExecuteRequest):
    """
    执行工具
    
    Args:
        request: 工具执行请求
        
    Returns:
        工具执行结果
    """
    # 构建执行上下文
    context = ToolContext(
        workspace_root=request.context.get("workspace_root", ""),
        user_id=request.context.get("user_id"),
        session_id=request.context.get("session_id"),
        request_id=request.context.get("request_id"),
    )
    
    # 执行工具
    result = await tool_executor.execute(
        tool_name=request.tool_name,
        parameters=request.parameters,
        context=context,
    )
    
    return ToolExecuteResponse(
        success=result.success,
        data=result.data,
        error=result.error,
        metadata=result.metadata,
    )


@router.get("/list")
async def list_tools():
    """
    列出所有可用工具
    
    Returns:
        工具列表
    """
    tools = tool_registry.list_all()
    return {
        "tools": [
            {
                "name": name,
                "description": tool.description,
                "category": tool.category,
                "architecture": tool.architecture,
            }
            for name, tool in tools.items()
        ],
        "count": len(tools),
    }


@router.get("/{tool_name}")
async def get_tool(tool_name: str):
    """
    获取工具信息
    
    Args:
        tool_name: 工具名称
        
    Returns:
        工具信息
    """
    tool = tool_registry.get(tool_name)
    if not tool:
        raise HTTPException(status_code=404, detail=f"工具 {tool_name} 不存在")
    
    return {
        "name": tool.name,
        "description": tool.description,
        "category": tool.category,
        "architecture": tool.architecture,
        "parameters": tool.parameters,
    }

