"""
工具执行器
负责执行工具并处理结果
"""

from typing import Any, Dict

from .registry import tool_registry
from .types import ToolContext, ToolResult

from ...logger import get_logger

logger = get_logger(__name__)


class ToolExecutor:
    """工具执行器"""
    
    def __init__(self):
        self.registry = tool_registry
    
    async def execute(
        self,
        tool_name: str,
        parameters: Dict[str, Any],
        context: ToolContext,
    ) -> ToolResult:
        """
        执行工具
        
        Args:
            tool_name: 工具名称
            parameters: 工具参数
            context: 执行上下文
            
        Returns:
            工具执行结果
        """
        # 获取工具定义
        tool = self.registry.get(tool_name)
        if not tool:
            logger.error("tool.executor.not_found", message="工具不存在", tool_name=tool_name)
            return ToolResult(
                success=False,
                error=f"工具 {tool_name} 不存在",
            )
        
        # 检查处理函数
        if not tool.handler:
            logger.error("tool.executor.no_handler", message="工具没有处理函数", tool_name=tool_name)
            return ToolResult(
                success=False,
                error=f"工具 {tool_name} 没有处理函数",
            )
        
        # 执行工具
        try:
            logger.info("tool.executor.executing", message="执行工具", tool_name=tool_name, parameters=parameters)
            
            # 调用处理函数
            if callable(tool.handler):
                result = await tool.handler(parameters, context) if hasattr(tool.handler, "__call__") else tool.handler(parameters, context)
            else:
                result = await tool.handler(parameters, context)
            
            # 处理结果
            if isinstance(result, ToolResult):
                return result
            elif isinstance(result, dict):
                return ToolResult(success=True, data=result)
            else:
                return ToolResult(success=True, data={"result": result})
        
        except Exception as e:
            logger.error("tool.executor.error", message="工具执行失败", tool_name=tool_name, error=str(e), exc_info=True)
            return ToolResult(
                success=False,
                error=f"工具执行失败: {str(e)}",
            )


# 全局工具执行器实例
tool_executor = ToolExecutor()

