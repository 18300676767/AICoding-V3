"""
聊天端点处理器
处理 /chat 和 /chat/stream 请求
"""

import asyncio
import json
import time
from typing import AsyncGenerator

from fastapi import Request, status
from fastapi.responses import JSONResponse, StreamingResponse

from backend.src.logger import get_logger
from backend.src.modules.conversation.context import ContextBuilder
from backend.src.modules.conversation.history import HistoryManager
from backend.src.modules.conversation.sse import SSEResponse
from backend.src.modules.router.handlers.chat_context_builder_v3 import ChatContextBuilderV3
from backend.src.modules.message.models import ChatMessage, ChatRequest, ChatResponse, ErrorResponse
from backend.src.modules.todo.manager import get_todo_manager
from backend.src.modules.websocket.connection import get_websocket_manager
from model.src.modules.adapter.factory import LLMAdapterFactory

# 导入拆分后的模块
from .chat_utils import normalize_model_for_adapter
from .chat_stream_post_processor import StreamPostProcessor
from .chat_stream_processor import StreamChatProcessor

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
        
        # 获取配置（在函数开始处获取一次，后续复用）
        from backend.src.config import get_config
        config = get_config()
        
        # V3（能力模型实现，默认启用）
        if config.use_prompt_engineering_v3:
            logger.info(
                "chat.prompt.v3.enabled",
                message="✅ 使用V3提示词工程系统（基于能力模型，动态组合提示词）",
                use_prompt_engineering_v3=config.use_prompt_engineering_v3
            )
            
            # 构建提示词上下文（V3使用能力模型动态组合提示词）
            system_prompt, prompt_builder, _ = await ChatContextBuilderV3.build_prompt_context(
                chat_request, session_id, history_manager=history_manager
            )
            
            logger.info(
                "chat.prompt.v3.built",
                message="V3提示词构建完成（基于能力模型）",
                prompt_length=len(system_prompt),
                prompt_preview=system_prompt[:200] + "..." if len(system_prompt) > 200 else system_prompt
            )
        # V4暂时不启用（保留代码，但不使用）
        elif config.use_prompt_engineering_v4:
            logger.warning(
                "chat.prompt.v4.disabled",
                message="⚠️ V4暂时不启用，使用V3（V3已实现能力模型）",
                use_prompt_engineering_v4=config.use_prompt_engineering_v4
            )
            # 即使配置了V4，也使用V3
            system_prompt, prompt_builder, _ = await ChatContextBuilderV3.build_prompt_context(
                chat_request, session_id, history_manager=history_manager
            )
        else:
            # 回退到V2或V1（不应该发生，因为V3默认启用）
            raise ValueError("提示词工程系统未配置")
        
        # V3统一使用任务链架构，所有问题都通过任务链解决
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
            session_id, ChatMessage(role="assistant", content=response.message)
        )

        # 更新会话（V3不再使用意图识别）
        await session_manager.update_session(
            session_id, message_count=session.message_count + 2
        )

        duration = (time.time() - start_time) * 1000
        
        # 验证上帝规则（如果启用）
        final_message = response.message
        if config.enable_golden_rules_validation:
            from backend.src.modules.validation.golden_rules_validator import get_golden_rules_validator
            validator = get_golden_rules_validator()
            is_valid, violations = validator.validate(response.message, response.tool_calls)
            
            if not is_valid:
                # 根据验证模式处理
                if config.golden_rules_validation_mode == "filter":
                    # 过滤违反规则的内容
                    final_message = validator.filter_violations(response.message, violations)
                elif config.golden_rules_validation_mode == "warn":
                    # 添加警告消息
                    warning = validator.generate_warning_message(violations)
                    if warning:
                        final_message = f"{warning}\n\n{response.message}"
                # "log" 模式已经在 validate 方法中记录了日志
        
        logger.info(
            "chat.response.sent",
            message="聊天响应已发送",
            trace_id=trace_id,
            duration_ms=round(duration, 2),
            message_length=len(final_message),
            response_preview=final_message[:200] + ("..." if len(final_message) > 200 else ""),
            has_tool_calls=bool(response.tool_calls),
            tool_call_count=len(response.tool_calls) if response.tool_calls else 0,
            tool_names=[tc.get("function", {}).get("name", "未知") for tc in (response.tool_calls or [])],
        )
        
        return JSONResponse(
            content=ChatResponse(
                message=final_message,
                model=response.model,
                trace_id=trace_id,
                tool_calls=response.tool_calls,
            ).model_dump(by_alias=True)
        )

    except Exception as e:
        logger.error("chat.error", message=str(e), trace_id=trace_id, exc_info=True)
        return JSONResponse(
            status_code=500,
            content=ErrorResponse(
                code="InternalError",
                message=str(e),
                trace_id=trace_id,
            ).model_dump(by_alias=True),
        )


async def handle_chat_stream(
    request: Request, chat_request: ChatRequest
) -> StreamingResponse | ErrorResponse:
    """
    处理流式聊天请求

    Args:
        request: FastAPI 请求对象
        chat_request: 聊天请求

    Returns:
        SSE 流式响应或错误响应
    """
    start_time = time.time()
    trace_id = chat_request.trace_id or f"chat-stream-{int(time.time() * 1000)}"

    try:
        logger.info(
            "chat.stream.request.start",
            message="收到流式聊天请求",
            trace_id=trace_id,
            message_length=len(chat_request.message),
            user_query=chat_request.message[:200] + ("..." if len(chat_request.message) > 200 else ""),
            workspace_root=chat_request.workspace_root,
        )

        # 使用初始化器初始化上下文
        from .chat_stream_initializer import StreamChatInitializer
        initializer = StreamChatInitializer(chat_request, trace_id)
        
        (
            error_response,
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
        ) = await initializer.initialize_context()
        
        # 如果初始化失败，返回错误
        if error_response:
            return error_response

        async def stream_generator() -> AsyncGenerator[dict, None]:
            """
            流式响应生成器
            使用 StreamChatProcessor 处理整个流式流程
            """
            full_response = ""
            tool_calls = []
            todo_manager = get_todo_manager()
            ws_manager = get_websocket_manager()
            
            try:
                logger.info(
                    "chat.stream.llm.start",
                    message="开始调用 LLM 流式接口",
                    trace_id=trace_id,
                    adapter_type=type(llm_adapter).__name__,
                    model=normalized_model,
                )
                
                # 使用流式处理器处理整个流程
                processor = StreamChatProcessor(
                    chat_request=chat_request,
                    trace_id=trace_id,
                    llm_adapter=llm_adapter,
                    normalized_model=normalized_model,
                    tools=tools,
                    tool_choice=tool_choice,
                    messages=messages,
                    workspace_root=chat_request.workspace_root,
                    max_recursion_depth=20,
                )
                
                # 处理流式响应
                last_chunk_has_done = False
                async for chunk_data in processor.process_stream():
                    # 收集完整响应和工具调用（用于后处理）
                    if chunk_data.get("content"):
                        full_response += chunk_data["content"]
                    
                    # 收集工具调用（如果有）
                    if chunk_data.get("tool_calls"):
                        if not tool_calls:
                            tool_calls = []
                        # 这里可以进一步处理工具调用收集
                    
                    # 检查最后一个chunk是否有done标记
                    if chunk_data.get("done"):
                        last_chunk_has_done = True
                    
                    # 直接转发响应块
                    yield chunk_data
                
                # 流结束后，确保发送done标记
                if not last_chunk_has_done:
                    # 如果最后一个chunk没有done标记，发送一个最终的done chunk
                    logger.debug(
                        "chat.stream.send_final_done",
                        message="发送最终的done标记",
                        trace_id=trace_id,
                    )
                    yield {"done": True}
                
                # 流结束后，处理空响应的情况
                has_content = bool(full_response.strip())
                if not has_content:
                    if tool_calls:
                        # 如果有工具调用但最终没有内容，可能是工具执行失败或 LLM 没有生成回答
                        error_message = "工具已执行，但未能生成回答。请检查工具执行结果或稍后重试。"
                        yield {
                            "content": error_message,
                            "done": True,
                        }
                        full_response = error_message
                    else:
                        # 如果既没有内容也没有工具调用，发送提示信息
                        error_message = "抱歉，我无法找到相关信息。请确认文件路径是否正确，或文件是否已解析并上传到图数据库。"
                        yield {
                            "content": error_message,
                            "done": True,
                        }
                        full_response = error_message
                
            except asyncio.CancelledError:
                # 流式响应被取消（客户端断开连接等）
                logger.info(
                    "chat.stream.cancelled",
                    message="流式响应已被取消",
                    trace_id=trace_id,
                )
                return
            except Exception as e:
                logger.error(
                    "chat.stream.llm.error",
                    message=f"LLM 流式调用失败: {str(e)}",
                    trace_id=trace_id,
                    exc_info=True,
                )
                # 发送错误信息给客户端
                try:
                    error_data = {"error": str(e), "done": True}
                    yield error_data
                except Exception:
                    # 如果yield也失败（可能客户端已断开），忽略
                    pass
                return

            # 后处理：TODO解析、历史保存、日志汇总
            try:
                post_processor = StreamPostProcessor(
                    session_id=session_id,
                    history_manager=history_manager,
                    todo_manager=todo_manager,
                    ws_manager=ws_manager,
                    session_manager=session_manager,
                    session=session,
                )
                
                # 处理TODO
                todos = await post_processor.process_todos(
                    full_response=full_response,
                    user_message=chat_request.message,
                )
                
                # 保存历史
                await post_processor.save_history(
                    user_message=chat_request.message,
                    full_response=full_response,
                    tool_calls=tool_calls,
                )
            except asyncio.CancelledError:
                logger.info("chat.stream.post_process.cancelled", message="后处理被取消")
                return
            except Exception as e:
                logger.warning("chat.stream.post_process.error", message=f"后处理失败: {e}", exc_info=True)

            # 记录响应汇总日志
            duration = (time.time() - start_time) * 1000
            post_processor.log_response_summary(
                full_response=full_response,
                tool_calls=tool_calls,
                todos=todos if 'todos' in locals() else [],
                duration_ms=duration,
                trace_id=trace_id,
            )

        return SSEResponse.create_stream(stream_generator())

    except Exception as e:
        logger.error(
            "chat.stream.error",
            message=str(e),
            trace_id=trace_id,
            exc_info=True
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

    except Exception as e:
        logger.error(
            "chat.stream.error",
            message=str(e),
            trace_id=trace_id,
            exc_info=True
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

