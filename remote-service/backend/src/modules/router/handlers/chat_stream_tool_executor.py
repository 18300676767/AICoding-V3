"""
流式聊天工具执行器
负责执行工具调用并返回结果
"""

import json
from typing import List, Dict, Any, Optional

from backend.src.logger import get_logger
from backend.src.modules.tool.manager import get_tool_manager

logger = get_logger(__name__)


class StreamToolExecutor:
    """流式工具执行器"""
    
    def __init__(self, workspace_root: Optional[str] = None):
        """
        初始化工具执行器
        
        Args:
            workspace_root: 工作区根目录
        """
        self.workspace_root = workspace_root
        self.tool_manager = get_tool_manager()
    
    async def execute_tools(
        self,
        tool_calls: List[Dict[str, Any]],
        trace_id: str,
        all_called_tools_global: List[str],
    ) -> List[Dict[str, Any]]:
        """
        执行工具调用列表
        
        Args:
            tool_calls: 工具调用列表
            trace_id: 追踪ID
            all_called_tools_global: 全局已调用工具列表（用于更新）
            
        Returns:
            工具执行结果列表
        """
        tool_results = []
        
        for tc in tool_calls:
            tool_id = tc.get("id", "")
            tool_name = tc.get("function", {}).get("name", "")
            tool_args_str = tc.get("function", {}).get("arguments", "")
            
            try:
                # 解析工具参数
                tool_args = json.loads(tool_args_str) if tool_args_str else {}
                
                logger.info(
                    "chat.stream.tool.executing",
                    message=f"执行工具: {tool_name}",
                    trace_id=trace_id,
                    tool_name=tool_name,
                    tool_args=tool_args
                )
                
                # 执行工具（传递workspace_root）
                tool_result = await self.tool_manager.execute_tool(
                    tool_name, 
                    tool_args,
                    workspace_root=self.workspace_root
                )
                
                # 记录到全局已调用工具列表
                if tool_name not in all_called_tools_global:
                    all_called_tools_global.append(tool_name)
                
                # 记录工具执行结果（详细日志）
                logger.info(
                    "chat.stream.tool.executed",
                    message=f"工具执行完成: {tool_name}",
                    trace_id=trace_id,
                    tool_name=tool_name,
                    tool_args=tool_args,
                    result_preview=str(tool_result)[:200] if tool_result else "无结果",
                    result_full=tool_result if isinstance(tool_result, dict) else None
                )
                
                # 构建工具结果消息
                tool_results.append({
                    "tool_call_id": tool_id,
                    "role": "tool",
                    "name": tool_name,
                    "content": json.dumps(tool_result, ensure_ascii=False) if isinstance(tool_result, (dict, list)) else str(tool_result),
                })
                
            except json.JSONDecodeError as e:
                logger.error(
                    "chat.stream.tool.args.parse_error",
                    message=f"工具参数解析失败: {tool_name}",
                    trace_id=trace_id,
                    tool_name=tool_name,
                    tool_args_str=tool_args_str,
                    error=str(e)
                )
                tool_results.append({
                    "tool_call_id": tool_id,
                    "role": "tool",
                    "name": tool_name,
                    "content": f"工具参数解析失败: {str(e)}",
                })
            except Exception as e:
                logger.error(
                    "chat.stream.tool.execution.error",
                    message=f"工具执行失败: {tool_name}",
                    trace_id=trace_id,
                    tool_name=tool_name,
                    error=str(e),
                    exc_info=True
                )
                tool_results.append({
                    "tool_call_id": tool_id,
                    "role": "tool",
                    "name": tool_name,
                    "content": f"工具执行失败: {str(e)}",
                })
        
        return tool_results
    
    async def execute_tool_recursive(
        self,
        tool_calls: List[Dict[str, Any]],
        trace_id: str,
        all_called_tools_global: List[str],
        log_prefix: str = "递归执行",
    ) -> List[Dict[str, Any]]:
        """
        递归执行工具调用（用于强制继续等场景）
        
        Args:
            tool_calls: 工具调用列表
            trace_id: 追踪ID
            all_called_tools_global: 全局已调用工具列表（用于更新）
            log_prefix: 日志前缀
            
        Returns:
            工具执行结果列表
        """
        tool_results = []
        
        for tc in tool_calls:
            tool_id = tc.get("id", "")
            tool_name = tc.get("function", {}).get("name", "")
            tool_args_str = tc.get("function", {}).get("arguments", "")
            
            try:
                tool_args = json.loads(tool_args_str) if tool_args_str else {}
                
                logger.info(
                    f"chat.stream.tool.executing.recursive.{log_prefix.lower().replace(' ', '_')}",
                    message=f"{log_prefix}工具: {tool_name}",
                    trace_id=trace_id,
                    tool_name=tool_name,
                    tool_args=tool_args
                )
                
                tool_result = await self.tool_manager.execute_tool(
                    tool_name, 
                    tool_args,
                    workspace_root=self.workspace_root
                )
                
                # 记录到全局已调用工具列表
                if tool_name not in all_called_tools_global:
                    all_called_tools_global.append(tool_name)
                
                logger.info(
                    f"chat.stream.tool.executed.recursive.{log_prefix.lower().replace(' ', '_')}",
                    message=f"{log_prefix}工具执行完成: {tool_name}",
                    trace_id=trace_id,
                    tool_name=tool_name,
                    result_preview=str(tool_result)[:200] if tool_result else "无结果",
                )
                
                tool_results.append({
                    "tool_call_id": tool_id,
                    "role": "tool",
                    "name": tool_name,
                    "content": json.dumps(tool_result, ensure_ascii=False) if isinstance(tool_result, (dict, list)) else str(tool_result),
                })
            except Exception as e:
                logger.error(
                    f"chat.stream.tool.error.recursive.{log_prefix.lower().replace(' ', '_')}",
                    message=f"{log_prefix}工具执行失败: {tool_name}",
                    trace_id=trace_id,
                    tool_name=tool_name,
                    error=str(e),
                    exc_info=True
                )
                tool_results.append({
                    "tool_call_id": tool_id,
                    "role": "tool",
                    "name": tool_name,
                    "content": f"工具执行失败: {str(e)}",
                })
        
        return tool_results
    
    def build_tool_call_messages(
        self,
        tool_calls: List[Dict[str, Any]],
        tool_results: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        """
        构建工具调用消息列表（用于添加到messages）
        
        Args:
            tool_calls: 工具调用列表
            tool_results: 工具执行结果列表
            
        Returns:
            消息列表
        """
        tool_call_messages = []
        
        # 添加工具调用消息
        for tc in tool_calls:
            tool_call_messages.append({
                "role": "assistant",
                "content": None,
                "tool_calls": [tc],
            })
        
        # 添加工具结果消息
        for tr in tool_results:
            tool_call_messages.append(tr)
        
        return tool_call_messages

