"""
非流式聊天处理器
"""

import time

from fastapi import Request, status
from fastapi.responses import JSONResponse

from backend.src.logger import get_logger
from backend.src.modules.conversation.context import ContextBuilder
from backend.src.modules.conversation.history import HistoryManager
from backend.src.modules.router.handlers.chat_context_builder_v3 import ChatContextBuilderV3
from backend.src.modules.message.models import ChatMessage, ChatRequest, ChatResponse, ErrorResponse
from backend.src.modules.message.validator import validate_chat_request
from backend.src.modules.todo.manager import get_todo_manager
from backend.src.modules.todo.models import TodoStatus
from backend.src.modules.todo.parser import parse_todos_from_markdown
from backend.src.modules.websocket.connection import get_websocket_manager
from model.src.modules.adapter.factory import LLMAdapterFactory
from .chat_utils import normalize_model_for_adapter

logger = get_logger(__name__)


async def handle_chat(request: Request, chat_request: ChatRequest) -> JSONResponse | ErrorResponse:
    """
    处理非流式聊天请求

    Args:
        request: FastAPI 请求对象
        chat_request: 聊天请求

    Returns:
        聊天响应或错误响应
    """
    start_time = time.time()
    trace_id = chat_request.trace_id or f"chat-{int(time.time() * 1000)}"

    try:
        logger.info(
            "chat.request.start",
            message="收到非流式聊天请求",
            trace_id=trace_id,
            message_length=len(chat_request.message),
            has_history=bool(chat_request.history),
        )

        # 获取或创建会话
        session_manager, session_id = await ChatContextBuilderV3.get_or_create_session(
            trace_id, chat_request.workspace_root
        )
        session = await session_manager.get_session(session_id)

        # 获取历史管理器
        history_manager = HistoryManager()
        
        # 选择提示词工程系统版本
        from backend.src.config import get_config
        config = get_config()
        
        # V3（能力模型实现，默认启用）
        if config.use_prompt_engineering_v3:
            logger.info(
                "chat.context.v3",
                message="使用 V3 提示词工程系统（能力模型实现）",
                trace_id=trace_id,
            )
            context_builder_v3 = ChatContextBuilderV3()
            system_prompt = await context_builder_v3.build_context(
                user_query=chat_request.message,
                workspace_root=chat_request.workspace_root,
                conversation_history=chat_request.history or [],
            )
        else:
            # 回退到旧版本
            logger.warn(
                "chat.context.fallback",
                message="V3 未启用，使用旧版本提示词工程系统",
                trace_id=trace_id,
            )
            context_builder = ContextBuilder(history_manager)
            system_prompt = await context_builder.build_system_prompt(
                session_id, chat_request.workspace_root
            )

        # 构建消息列表
        context_builder = ContextBuilder(history_manager)
        messages = await context_builder.build_messages(
            session_id, chat_request.message, system_prompt
        )

        # 调用 LLM
        try:
            llm_adapter = LLMAdapterFactory.get_default()
        except ValueError as e:
            error_response = ErrorResponse(
                code="LLMNotConfigured",
                message="LLM provider is not configured. Please set at least one LLM API key in environment variables.",
                trace_id=trace_id,
            )
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content=error_response.model_dump(by_alias=True),
            )
        
        # 规范化模型名称，确保与适配器匹配
        normalized_model = normalize_model_for_adapter(llm_adapter, chat_request.model)
        
        # 获取可用工具（如果LLM支持Function Calling）
        tools = None
        if llm_adapter.supports_function_calling():
            from backend.src.modules.tool.manager import get_tool_manager
            tool_manager = get_tool_manager()
            tools = tool_manager.get_tools_for_llm()
            logger.debug(
                "chat.tools.provided",
                message="为LLM提供工具",
                tool_count=len(tools) if tools else 0,
                tool_names=[t["function"]["name"] for t in (tools or [])]
            )
        
        response = await llm_adapter.chat(
            messages=messages,
            model=normalized_model,  # 如果为 None，使用适配器的默认模型
            temperature=chat_request.temperature,
            max_tokens=chat_request.max_tokens,
            tools=tools,  # 传递工具定义
        )

        # 保存对话历史
        await history_manager.add_message(
            session_id, ChatMessage(role="user", content=chat_request.message)
        )
        await history_manager.add_message(
            session_id, ChatMessage(role="assistant", content=response.content)
        )

        # 解析 TODO
        todos = parse_todos_from_markdown(response.content)
        if todos:
            todo_manager = get_todo_manager()
            for todo in todos:
                await todo_manager.add_todo(
                    session_id=session_id,
                    content=todo.content,
                    status=TodoStatus.PENDING,
                    metadata={"trace_id": trace_id},
                )

        # 发送 WebSocket 通知（如果有连接）
        ws_manager = get_websocket_manager()
        if ws_manager.has_connection(session_id):
            await ws_manager.send_message(
                session_id,
                {
                    "type": "chat_response",
                    "content": response.content,
                    "trace_id": trace_id,
                },
            )

        duration = time.time() - start_time
        logger.info(
            "chat.request.complete",
            message="非流式聊天请求完成",
            trace_id=trace_id,
            duration_ms=round(duration * 1000, 2),
            response_length=len(response.content),
        )

        return JSONResponse(
            content=ChatResponse(
                content=response.content,
                trace_id=trace_id,
                todos=todos,
            ).model_dump(by_alias=True),
        )

    except Exception as e:
        logger.error(
            "chat.request.error",
            message=str(e),
            trace_id=trace_id,
            exc_info=True,
        )
        error_response = ErrorResponse(
            code="InternalError",
            message=str(e),
            trace_id=trace_id,
        )
        return JSONResponse(
            status_code=500,
            content=error_response.model_dump(by_alias=True),
        )

