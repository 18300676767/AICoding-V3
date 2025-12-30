"""
流式聊天初始化器
负责初始化会话、历史、提示词等上下文
"""

from typing import Tuple, Optional, Dict, Any

from backend.src.logger import get_logger
from backend.src.modules.conversation.context import ContextBuilder
from backend.src.modules.conversation.history import HistoryManager
from backend.src.modules.router.handlers.chat_context_builder_v3 import ChatContextBuilderV3
from backend.src.modules.message.models import ChatRequest, ErrorResponse
from model.src.modules.adapter.factory import LLMAdapterFactory
from fastapi import status
from fastapi.responses import JSONResponse

logger = get_logger(__name__)


class StreamChatInitializer:
    """流式聊天初始化器"""
    
    def __init__(self, chat_request: ChatRequest, trace_id: str):
        """
        初始化器
        
        Args:
            chat_request: 聊天请求
            trace_id: 追踪ID
        """
        self.chat_request = chat_request
        self.trace_id = trace_id
    
    async def initialize_context(
        self,
    ) -> Tuple[
        Optional[JSONResponse],
        Optional[Any],  # session_manager
        Optional[str],  # session_id
        Optional[Any],  # session
        Optional[HistoryManager],  # history_manager
        Optional[str],  # system_prompt
        Optional[Any],  # prompt_builder
        Optional[list],  # messages
        Optional[Any],  # llm_adapter
        Optional[str],  # normalized_model
        Optional[list],  # tools
        Optional[str],  # tool_choice
    ]:
        """
        初始化聊天上下文
        
        Returns:
            (error_response, session_manager, session_id, session, history_manager,
             system_prompt, prompt_builder, messages, llm_adapter, normalized_model, tools, tool_choice)
            如果初始化失败，error_response 不为 None
        """
        try:
            # 获取或创建会话
            session_manager, session_id = await ChatContextBuilderV3.get_or_create_session(
                self.trace_id, self.chat_request.workspace_root
            )
            session = await session_manager.get_session(session_id)
            
            # 获取历史管理器
            history_manager = HistoryManager()
            
            # 选择提示词工程系统版本
            from backend.src.config import get_config
            config = get_config()
            
            # V4优先（完全基于能力模型驱动）
            if config.use_prompt_engineering_v4:
                from backend.src.modules.router.handlers.chat_context_builder_v4 import ChatContextBuilderV4
                
                logger.info(
                    "chat.prompt.v4.enabled",
                    message="✅ 使用V4提示词工程系统（完全基于能力模型驱动，流式）",
                    use_prompt_engineering_v4=config.use_prompt_engineering_v4
                )
                
                # 构建提示词上下文（V4基于能力模型动态组合）
                system_prompt, prompt_builder, _ = await ChatContextBuilderV4.build_prompt_context(
                    self.chat_request, session_id, history_manager=history_manager
                )
                
                logger.info(
                    "chat.prompt.v4.built",
                    message="V4提示词构建完成（基于能力模型，流式）",
                    prompt_length=len(system_prompt),
                    prompt_preview=system_prompt[:200] + "..." if len(system_prompt) > 200 else system_prompt
                )
            # V3（场景化提示词 + 能力模型基础架构）
            elif config.use_prompt_engineering_v3:
                logger.info(
                    "chat.prompt.v3.enabled",
                    message="✅ 使用V3提示词工程系统（基于能力模型，动态组合提示词，流式）",
                    use_prompt_engineering_v3=config.use_prompt_engineering_v3
                )
                
                # 构建提示词上下文（V3使用能力模型动态组合提示词）
                system_prompt, prompt_builder, _ = await ChatContextBuilderV3.build_prompt_context(
                    self.chat_request, session_id, history_manager=history_manager
                )
                
                logger.info(
                    "chat.prompt.v3.built",
                    message="V3提示词构建完成（基于能力模型，流式）",
                    prompt_length=len(system_prompt),
                    prompt_preview=system_prompt[:200] + "..." if len(system_prompt) > 200 else system_prompt
                )
            else:
                # 回退到V2或V1（不应该发生，因为V3默认启用）
                raise ValueError("提示词工程系统未配置")
            
            # V3统一使用任务链架构，所有问题都通过任务链解决
            # 构建消息列表
            context_builder = ContextBuilder(history_manager)
            messages = await context_builder.build_messages(
                session_id, self.chat_request.message, system_prompt
            )
            
            # 调用 LLM（流式）
            try:
                llm_adapter = LLMAdapterFactory.get_default()
            except ValueError as e:
                error_response = ErrorResponse(
                    code="LLMNotConfigured",
                    message="LLM provider is not configured. Please set at least one LLM API key in environment variables.",
                    trace_id=self.trace_id,
                )
                return (
                    JSONResponse(
                        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                        content=error_response.model_dump(by_alias=True),
                    ),
                    None, None, None, None, None, None, None, None, None, None, None
                )
            
            # 规范化模型名称
            from .chat_utils import normalize_model_for_adapter
            normalized_model = normalize_model_for_adapter(llm_adapter, self.chat_request.model)
            
            # 获取可用工具（如果LLM支持Function Calling）
            tools = None
            tool_choice = None
            if llm_adapter.supports_function_calling():
                from backend.src.modules.tool.manager import get_tool_manager
                tool_manager = get_tool_manager()
                tools = tool_manager.get_tools_for_llm()
                
                # V3系统：统一任务链架构，所有问题都鼓励调用工具
                if tools:
                    tool_choice = "auto"
                    logger.info(
                        "chat.stream.tool_choice.v3",
                        message="V3系统：设置tool_choice=auto（统一任务链架构）",
                        tool_choice=tool_choice
                    )
                
                logger.debug(
                    "chat.stream.tools.provided",
                    message="为LLM流式调用提供工具",
                    tool_count=len(tools) if tools else 0,
                    tool_names=[t["function"]["name"] for t in (tools or [])],
                    tool_choice=tool_choice
                )
            
            return (
                None,  # 无错误
                session_manager,
                session_id,
                session,
                history_manager,
                system_prompt,
                prompt_builder,
                messages,
                llm_adapter,
                normalized_model,
                tools,
                tool_choice,
            )
            
        except Exception as e:
            logger.error(
                "chat.stream.initialize.error",
                message=f"初始化失败: {str(e)}",
                trace_id=self.trace_id,
                exc_info=True
            )
            error_response = ErrorResponse(
                code="InitializationError",
                message=str(e),
                trace_id=self.trace_id,
            )
            return (
                JSONResponse(
                    status_code=500,
                    content=error_response.model_dump(by_alias=True),
                ),
                None, None, None, None, None, None, None, None, None, None, None
            )

