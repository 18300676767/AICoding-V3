"""
流式聊天处理器
负责管理整个流式处理流程
"""

import asyncio
from typing import AsyncGenerator, List, Dict, Any, Optional

from backend.src.logger import get_logger
from backend.src.modules.message.models import ChatRequest
from .chat_stream_llm_handler import StreamLLMHandler
from .chat_stream_tool_executor import StreamToolExecutor
from .chat_stream_task_enforcer import TaskEnforcer
from .chat_stream_validator import StreamValidator
from .chat_stream_recursive_handler import RecursiveToolHandler

logger = get_logger(__name__)


class StreamChatProcessor:
    """流式聊天处理器"""
    
    def __init__(
        self,
        chat_request: ChatRequest,
        trace_id: str,
        llm_adapter,
        normalized_model: str,
        tools: Optional[List[Dict[str, Any]]],
        tool_choice: Optional[str],
        messages: List[Dict[str, Any]],
        workspace_root: Optional[str],
        max_recursion_depth: int = 20,
    ):
        """
        初始化流式处理器
        
        Args:
            chat_request: 聊天请求
            trace_id: 追踪ID
            llm_adapter: LLM适配器
            normalized_model: 规范化后的模型名称
            tools: 工具列表
            tool_choice: 工具选择策略
            messages: 消息列表
            workspace_root: 工作区根目录
            max_recursion_depth: 最大递归深度
        """
        self.chat_request = chat_request
        self.trace_id = trace_id
        self.llm_adapter = llm_adapter
        self.normalized_model = normalized_model
        self.tools = tools
        self.tool_choice = tool_choice
        self.messages = messages
        self.workspace_root = workspace_root
        self.max_recursion_depth = max_recursion_depth
        
        # 初始化各个处理器
        self.llm_handler = StreamLLMHandler(
            llm_adapter=llm_adapter,
            normalized_model=normalized_model,
            tools=tools,
            chat_request=chat_request,
        )
        self.tool_executor = StreamToolExecutor(workspace_root=workspace_root)
        self.task_enforcer = TaskEnforcer()
        self.validator = StreamValidator()
    
    async def process_stream(
        self,
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """
        处理流式响应
        
        Yields:
            流式响应块
        """
        full_response = ""
        tool_calls = []
        tool_call_arguments = {}
        has_content = False
        current_recursion_depth = 0
        all_called_tools_global = []
        
        try:
            # 第一轮LLM调用
            async for chunk_data in self.llm_handler.stream_llm_response(
                messages=self.messages,
                tool_choice=self.tool_choice,
            ):
                # 处理内容块
                if chunk_data.get("content"):
                    full_response += chunk_data["content"]
                    has_content = True
                    yield {
                        "content": chunk_data["content"],
                        "done": chunk_data.get("done", False),
                    }
                
                # 收集工具调用
                if chunk_data.get("tool_calls"):
                    self.llm_handler.collect_tool_calls(
                        chunk=chunk_data,
                        tool_calls=tool_calls,
                        tool_call_arguments=tool_call_arguments,
                    )
                
                # 如果流结束且有工具调用，执行工具
                if chunk_data.get("done") and tool_calls:
                    logger.info(
                        "chat.stream.tool_calls.detected",
                        message="检测到工具调用，准备执行",
                        trace_id=self.trace_id,
                        tool_call_count=len(tool_calls),
                        tool_names=[tc.get("function", {}).get("name", "未知") for tc in tool_calls]
                    )
                    
                    # 执行工具并继续处理
                    async for chunk_data in self._handle_tool_execution_loop(
                        tool_calls=tool_calls,
                        full_response=full_response,
                        has_content=has_content,
                        tool_call_arguments=tool_call_arguments,
                        current_recursion_depth=current_recursion_depth,
                        all_called_tools_global=all_called_tools_global,
                    ):
                        yield chunk_data
                        if chunk_data.get("content"):
                            full_response += chunk_data.get("content", "")
                            has_content = True
                        if chunk_data.get("done"):
                            break
                    
                    # 重置状态
                    full_response = ""
                    has_content = False
                    tool_calls = []
                    tool_call_arguments = {}
            
            # 流结束后，检测代码生成任务是否完成
            await self._handle_task_enforcement(
                full_response=full_response,
                tool_calls=tool_calls,
                all_called_tools_global=all_called_tools_global,
                current_recursion_depth=current_recursion_depth,
            )
            
            # 检测"说明但不调用"的情况
            if full_response.strip():
                mentioned_tools = self.validator.detect_mentioned_but_not_called(
                    full_response=full_response,
                    called_tool_names=all_called_tools_global,
                )
                
                if mentioned_tools:
                    logger.warning(
                        "chat.stream.tool.mentioned_but_not_called",
                        message="LLM在文本中提到了工具调用但没有实际调用（违反核心执行规则）",
                        trace_id=self.trace_id,
                        mentioned_tools=mentioned_tools,
                        called_tools=all_called_tools_global,
                        response_preview=full_response[:300]
                    )
                    
                    # 强制调用工具
                    async for chunk_data in self._handle_force_tool_call(
                        mentioned_tools=mentioned_tools,
                        all_called_tools_global=all_called_tools_global,
                    ):
                        yield chunk_data
            
            # 处理空响应
            if not has_content and not full_response.strip():
                error_message = self._handle_empty_response(tool_calls)
                yield {
                    "content": error_message,
                    "done": True,
                }
                full_response = error_message
            else:
                # 如果有内容，确保发送最终的done标记
                # 注意：这里不发送额外的chunk，因为最后一个chunk可能已经有done标记
                # 如果没有，会在chat.py的stream_generator中补充
                pass
                
        except asyncio.CancelledError:
            logger.info(
                "chat.stream.cancelled",
                message="流式响应已被取消",
                trace_id=self.trace_id,
            )
            return
        except Exception as e:
            logger.error(
                "chat.stream.llm.error",
                message=f"LLM 流式调用失败: {str(e)}",
                trace_id=self.trace_id,
                exc_info=True,
            )
            try:
                yield {"error": str(e), "done": True}
            except Exception:
                pass
            return
    
    async def _handle_tool_execution_loop(
        self,
        tool_calls: List[Dict[str, Any]],
        full_response: str,
        has_content: bool,
        tool_call_arguments: Dict[str, Dict[str, Any]],
        current_recursion_depth: int,
        all_called_tools_global: List[str],
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """
        处理工具执行循环（递归）
        
        Args:
            tool_calls: 工具调用列表
            full_response: 当前完整响应
            has_content: 是否有内容
            tool_call_arguments: 工具调用参数字典
            current_recursion_depth: 当前递归深度
            all_called_tools_global: 全局已调用工具列表
            
        Yields:
            流式响应块
        """
        if current_recursion_depth >= self.max_recursion_depth:
            logger.warning(
                "chat.stream.tool.recursive_limit",
                message="达到最大递归深度，停止工具执行",
                trace_id=self.trace_id,
                recursion_depth=current_recursion_depth,
                max_depth=self.max_recursion_depth
            )
            return
        
        # 执行工具
        tool_results = await self.tool_executor.execute_tools(
            tool_calls=tool_calls,
            trace_id=self.trace_id,
            all_called_tools_global=all_called_tools_global,
        )
        
        # 构建工具调用消息
        tool_call_messages = self.tool_executor.build_tool_call_messages(
            tool_calls=tool_calls,
            tool_results=tool_results,
        )
        self.messages.extend(tool_call_messages)
        
        # 继续调用LLM
        current_recursion_depth += 1
        new_tool_calls = []
        new_tool_call_arguments = {}
        
        async for chunk_data in self.llm_handler.stream_llm_response(
            messages=self.messages,
            tool_choice=self.tool_choice,
        ):
            if chunk_data.get("content"):
                yield {
                    "content": chunk_data["content"],
                    "done": chunk_data.get("done", False),
                }
            
            # 收集新的工具调用
            if chunk_data.get("tool_calls"):
                self.llm_handler.collect_tool_calls(
                    chunk=chunk_data,
                    tool_calls=new_tool_calls,
                    tool_call_arguments=new_tool_call_arguments,
                )
            
            if chunk_data.get("done"):
                break
        
        # 如果还有新的工具调用，递归处理
        if new_tool_calls:
            async for chunk_data in self._handle_tool_execution_loop(
                tool_calls=new_tool_calls,
                full_response="",
                has_content=False,
                tool_call_arguments=new_tool_call_arguments,
                current_recursion_depth=current_recursion_depth,
                all_called_tools_global=all_called_tools_global,
            ):
                yield chunk_data
    
    async def _handle_task_enforcement(
        self,
        full_response: str,
        tool_calls: List[Dict[str, Any]],
        all_called_tools_global: List[str],
        current_recursion_depth: int,
    ) -> None:
        """
        处理任务强制继续逻辑
        
        Args:
            full_response: 完整响应
            tool_calls: 工具调用列表
            all_called_tools_global: 全局已调用工具列表
            current_recursion_depth: 当前递归深度
        """
        # 检测代码生成任务
        is_code_generation_task = self.task_enforcer.detect_code_generation_task(
            self.chat_request.message
        )
        
        # 获取当前轮次的工具调用
        all_called_tools = []
        if tool_calls:
            for tc in tool_calls:
                tool_name = tc.get("function", {}).get("name", "")
                all_called_tools.append(tool_name)
                if tool_name not in all_called_tools_global:
                    all_called_tools_global.append(tool_name)
        
        # 检查代码生成任务是否完成
        called_apply_code_changes = self.task_enforcer.check_code_generation_completion(
            all_called_tools_global
        )
        only_query_tools = self.task_enforcer.check_only_query_tools(
            all_called_tools_global
        )
        
        # 如果需要强制继续
        if self.task_enforcer.should_force_continue(
            is_code_generation_task=is_code_generation_task,
            called_apply_code_changes=called_apply_code_changes,
            only_query_tools=only_query_tools,
            current_recursion_depth=current_recursion_depth,
            max_recursion_depth=self.max_recursion_depth,
        ):
            logger.warning(
                "chat.stream.code_generation.incomplete",
                message="代码生成任务未完成：只调用了查询工具，未调用apply_code_changes，强制继续执行",
                trace_id=self.trace_id,
                user_query=self.chat_request.message,
                called_tools=all_called_tools_global,
                recursion_depth=current_recursion_depth,
                max_depth=self.max_recursion_depth
            )
            
            # 添加系统消息，强制LLM继续执行代码编写
            force_continue_message = self.task_enforcer.build_force_continue_message(
                self.chat_request.message
            )
            self.messages.append(force_continue_message)
    
    async def _handle_force_tool_call(
        self,
        mentioned_tools: List[str],
        all_called_tools_global: List[str],
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """
        处理强制工具调用
        
        Args:
            mentioned_tools: 提到但未调用的工具列表
            all_called_tools_global: 全局已调用工具列表
            
        Yields:
            流式响应块
        """
        if not mentioned_tools or not self.tools:
            return
        
        logger.info(
            "chat.stream.tool.force_call",
            message="检测到说明但不调用，强制LLM继续调用工具",
            trace_id=self.trace_id,
            mentioned_tools=mentioned_tools
        )
        
        # 添加系统消息，要求LLM立即调用工具
        force_call_message = self.validator.build_force_call_message(mentioned_tools)
        self.messages.append(force_call_message)
        
        # 继续调用LLM
        tool_calls = []
        tool_call_arguments = {}
        
        async for chunk_data in self.llm_handler.stream_llm_response(
            messages=self.messages,
            tool_choice=self.tool_choice,
        ):
            if chunk_data.get("content"):
                yield {
                    "content": chunk_data["content"],
                    "done": chunk_data.get("done", False),
                }
            
            # 收集工具调用
            if chunk_data.get("tool_calls"):
                self.llm_handler.collect_tool_calls(
                    chunk=chunk_data,
                    tool_calls=tool_calls,
                    tool_call_arguments=tool_call_arguments,
                )
            
            if chunk_data.get("done"):
                if tool_calls:
                    break
                break
        
        # 如果强制调用后有工具调用，执行工具
        if tool_calls:
            tool_results = await self.tool_executor.execute_tools(
                tool_calls=tool_calls,
                trace_id=self.trace_id,
                all_called_tools_global=all_called_tools_global,
            )
            
            # 如果工具执行成功，继续调用LLM
            if tool_results:
                tool_call_messages = self.tool_executor.build_tool_call_messages(
                    tool_calls=tool_calls,
                    tool_results=tool_results,
                )
                self.messages.extend(tool_call_messages)
                
                # 继续调用LLM
                async for chunk_data in self.llm_handler.stream_llm_response(
                    messages=self.messages,
                    tool_choice=self.tool_choice,
                ):
                    if chunk_data.get("content"):
                        yield {
                            "content": chunk_data["content"],
                            "done": chunk_data.get("done", False),
                        }
                    if chunk_data.get("done"):
                        break
    
    def _handle_empty_response(
        self,
        tool_calls: List[Dict[str, Any]],
    ) -> str:
        """
        处理空响应情况
        
        Args:
            tool_calls: 工具调用列表
            
        Returns:
            错误消息
        """
        if tool_calls:
            return "工具已执行，但未能生成回答。请检查工具执行结果或稍后重试。"
        else:
            return "抱歉，我无法找到相关信息。请确认文件路径是否正确，或文件是否已解析并上传到图数据库。"

