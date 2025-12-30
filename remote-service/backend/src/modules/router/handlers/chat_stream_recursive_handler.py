"""
流式聊天递归工具执行处理器
负责处理递归工具执行逻辑
"""

from typing import List, Dict, Any, AsyncGenerator, Optional

from backend.src.logger import get_logger
from .chat_stream_tool_executor import StreamToolExecutor

logger = get_logger(__name__)


class RecursiveToolHandler:
    """递归工具执行处理器"""
    
    def __init__(
        self,
        llm_adapter,
        normalized_model: str,
        tools: Optional[List[Dict[str, Any]]],
        chat_request,
        workspace_root: Optional[str],
        max_recursion_depth: int = 20,
    ):
        """
        初始化递归处理器
        
        Args:
            llm_adapter: LLM适配器
            normalized_model: 规范化后的模型名称
            tools: 工具列表
            chat_request: 聊天请求
            workspace_root: 工作区根目录
            max_recursion_depth: 最大递归深度
        """
        self.llm_adapter = llm_adapter
        self.normalized_model = normalized_model
        self.tools = tools
        self.chat_request = chat_request
        self.workspace_root = workspace_root
        self.max_recursion_depth = max_recursion_depth
        self.tool_executor = StreamToolExecutor(workspace_root=workspace_root)
    
    async def handle_recursive_tool_execution(
        self,
        tool_calls: List[Dict[str, Any]],
        messages: List[Dict[str, Any]],
        trace_id: str,
        all_called_tools_global: List[str],
        current_recursion_depth: int,
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """
        处理递归工具执行
        
        Args:
            tool_calls: 工具调用列表
            messages: 消息列表
            trace_id: 追踪ID
            all_called_tools_global: 全局已调用工具列表
            current_recursion_depth: 当前递归深度
            
        Yields:
            流式响应块
        """
        if current_recursion_depth >= self.max_recursion_depth:
            logger.warning(
                "chat.stream.tool.recursive_limit",
                message="强制继续执行后仍有工具调用，但已达到最大递归深度，停止执行",
                trace_id=trace_id,
                tool_calls=[tc.get("function", {}).get("name", "") for tc in tool_calls],
                recursion_depth=current_recursion_depth,
                max_depth=self.max_recursion_depth
            )
            return
        
        # 执行工具
        current_recursion_depth += 1
        logger.info(
            "chat.stream.tool.recursive_continue",
            message="强制继续执行后仍有工具调用，继续执行",
            trace_id=trace_id,
            tool_calls=[tc.get("function", {}).get("name", "") for tc in tool_calls],
            recursion_depth=current_recursion_depth
        )
        
        tool_results = await self.tool_executor.execute_tool_recursive(
            tool_calls=tool_calls,
            trace_id=trace_id,
            all_called_tools_global=all_called_tools_global,
            log_prefix="递归执行",
        )
        
        # 如果工具执行成功，继续调用LLM
        if tool_results:
            tool_call_messages = self.tool_executor.build_tool_call_messages(
                tool_calls=tool_calls,
                tool_results=tool_results,
            )
            messages.extend(tool_call_messages)
            
            # 继续调用LLM
            async for chunk in self.llm_adapter.chat_stream(
                messages=messages,
                model=self.normalized_model,
                temperature=self.chat_request.temperature,
                max_tokens=self.chat_request.max_tokens,
                tools=self.tools,
                tool_choice="auto",
            ):
                if chunk.content:
                    yield {
                        "content": chunk.content,
                        "done": chunk.done,
                    }
                if chunk.done:
                    break
    
    async def handle_force_continue_recursive(
        self,
        messages: List[Dict[str, Any]],
        trace_id: str,
        all_called_tools_global: List[str],
        current_recursion_depth: int,
        force_continue_message: Dict[str, str],
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """
        处理强制继续后的递归执行
        
        Args:
            messages: 消息列表
            trace_id: 追踪ID
            all_called_tools_global: 全局已调用工具列表
            current_recursion_depth: 当前递归深度
            force_continue_message: 强制继续消息
            
        Yields:
            流式响应块
        """
        if current_recursion_depth >= self.max_recursion_depth:
            return
        
        current_recursion_depth += 1
        messages.append(force_continue_message)
        
        logger.info(
            "chat.stream.code_generation.force_continue.recursive",
            message="递归执行后继续强制代码生成",
            trace_id=trace_id,
            recursion_depth=current_recursion_depth
        )
        
        # 继续调用LLM，强制其调用apply_code_changes
        full_response = ""
        has_content = False
        tool_calls = []
        tool_call_arguments = {}
        
        async for chunk in self.llm_adapter.chat_stream(
            messages=messages,
            model=self.normalized_model,
            temperature=self.chat_request.temperature,
            max_tokens=self.chat_request.max_tokens,
            tools=self.tools,
            tool_choice="auto",
        ):
            if chunk.content:
                full_response += chunk.content
                has_content = True
                yield {
                    "content": chunk.content,
                    "done": chunk.done,
                }
            
            if chunk.tool_calls:
                for tc in chunk.tool_calls:
                    tool_id = tc.get("id", "")
                    tool_name = tc.get("function", {}).get("name", "")
                    tool_args_str = tc.get("function", {}).get("arguments", "")
                    
                    if tool_id and tool_name:
                        if tool_id not in tool_call_arguments:
                            tool_call_arguments[tool_id] = {
                                "id": tool_id,
                                "type": tc.get("type", "function"),
                                "function": {
                                    "name": tool_name,
                                    "arguments": "",
                                }
                            }
                            tool_calls.append(tool_call_arguments[tool_id])
                        
                        if tool_args_str:
                            tool_call_arguments[tool_id]["function"]["arguments"] += tool_args_str
            
            if chunk.done:
                if tool_calls:
                    break
                break
        
        # 如果LLM调用了工具，执行工具
        if tool_calls:
            tool_results = await self.tool_executor.execute_tool_recursive(
                tool_calls=tool_calls,
                trace_id=trace_id,
                all_called_tools_global=all_called_tools_global,
                log_prefix="强制继续后递归执行",
            )
            
            # 如果工具执行成功，继续调用LLM（递归）
            if tool_results:
                tool_call_messages = self.tool_executor.build_tool_call_messages(
                    tool_calls=tool_calls,
                    tool_results=tool_results,
                )
                messages.extend(tool_call_messages)
                
                # 继续递归调用LLM（但限制深度）
                if current_recursion_depth < self.max_recursion_depth:
                    current_recursion_depth += 1
                    async for chunk in self.llm_adapter.chat_stream(
                        messages=messages,
                        model=self.normalized_model,
                        temperature=self.chat_request.temperature,
                        max_tokens=self.chat_request.max_tokens,
                        tools=self.tools,
                        tool_choice="auto",
                    ):
                        if chunk.content:
                            yield {
                                "content": chunk.content,
                                "done": chunk.done,
                            }
                        if chunk.done:
                            break

