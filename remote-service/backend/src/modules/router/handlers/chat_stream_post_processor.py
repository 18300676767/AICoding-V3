"""
流式聊天后处理器
负责处理流式响应后的逻辑：TODO解析、历史保存、WebSocket通知、日志汇总等
"""

import asyncio
from datetime import datetime
from typing import List, Dict, Any, Optional

from backend.src.logger import get_logger
from backend.src.modules.conversation.history import HistoryManager
from backend.src.modules.message.models import ChatMessage
from backend.src.modules.todo.manager import get_todo_manager
from backend.src.modules.todo.parser import parse_todos_from_markdown
from backend.src.modules.websocket.connection import get_websocket_manager

logger = get_logger(__name__)


class StreamPostProcessor:
    """流式响应后处理器"""
    
    def __init__(
        self,
        session_id: str,
        history_manager: HistoryManager,
        todo_manager,
        ws_manager,
        session_manager,
        session,
    ):
        """
        初始化后处理器
        
        Args:
            session_id: 会话ID
            history_manager: 历史管理器
            todo_manager: TODO管理器
            ws_manager: WebSocket管理器
            session_manager: 会话管理器
            session: 会话对象
        """
        self.session_id = session_id
        self.history_manager = history_manager
        self.todo_manager = todo_manager
        self.ws_manager = ws_manager
        self.session_manager = session_manager
        self.session = session
    
    async def process_todos(
        self,
        full_response: str,
        user_message: str,
    ) -> List[Any]:
        """
        处理TODO解析和推送
        
        Args:
            full_response: LLM的完整响应
            user_message: 用户消息
            
        Returns:
            TODO列表
        """
        todos = []
        try:
            todos = parse_todos_from_markdown(full_response)
            if todos:
                # 存储到内存
                todo_list = self.todo_manager.create_todos(self.session_id, todos)
                
                # 通过 WebSocket 推送 todo-list
                if self.ws_manager.has_connection(self.session_id):
                    try:
                        await self.ws_manager.send_message(
                            self.session_id,
                            {
                                "type": "todo-list",
                                "data": {
                                    "session_id": self.session_id,
                                    "todos": [
                                        {
                                            "id": todo.id,
                                            "content": todo.content,
                                            "status": todo.status.value,
                                            "depends_on": todo.depends_on,
                                            "created_at": todo.created_at.isoformat(),
                                        }
                                        for todo in todos
                                    ],
                                },
                                "timestamp": datetime.now().isoformat(),
                                "session_id": self.session_id,
                            },
                        )
                        logger.info(
                            "chat.stream.todos.sent",
                            message=f"已通过 WebSocket 推送 {len(todos)} 个 todos",
                            session_id=self.session_id,
                            todo_count=len(todos),
                        )
                    except asyncio.CancelledError:
                        logger.info("chat.stream.todos.send.cancelled", message="WebSocket发送被取消")
                    except Exception as e:
                        logger.warning("chat.stream.todos.send.error", message=f"WebSocket发送失败: {e}")
        except asyncio.CancelledError:
            logger.info("chat.stream.todos.process.cancelled", message="TODO处理被取消")
        except Exception as e:
            logger.warning("chat.stream.todos.process.error", message=f"TODO处理失败: {e}", exc_info=True)
        
        return todos
    
    async def save_history(
        self,
        user_message: str,
        full_response: str,
        tool_calls: List[Dict[str, Any]],
    ) -> None:
        """
        保存对话历史
        
        Args:
            user_message: 用户消息
            full_response: LLM的完整响应
            tool_calls: 工具调用列表
        """
        try:
            await self.history_manager.add_message(
                self.session_id, ChatMessage(role="user", content=user_message)
            )
            
            # 处理助手回复：如果内容为空但有工具调用，生成描述性内容
            assistant_content = full_response.strip()
            if not assistant_content and tool_calls:
                # 生成工具调用的描述性内容
                tool_names = [tc.get("function", {}).get("name", "未知工具") for tc in tool_calls]
                assistant_content = f"调用了工具: {', '.join(tool_names)}"
            elif not assistant_content:
                # 如果既没有内容也没有工具调用，使用默认值
                assistant_content = "[无响应内容]"
            
            # 验证上帝规则（如果启用）
            from backend.src.config import get_config
            config = get_config()
            if config.enable_golden_rules_validation:
                from backend.src.modules.validation.golden_rules_validator import get_golden_rules_validator
                validator = get_golden_rules_validator()
                is_valid, violations = validator.validate(assistant_content, tool_calls)
                
                if not is_valid:
                    # 根据验证模式处理
                    if config.golden_rules_validation_mode == "filter":
                        # 过滤违反规则的内容
                        assistant_content = validator.filter_violations(assistant_content, violations)
                    elif config.golden_rules_validation_mode == "warn":
                        # 添加警告消息
                        warning = validator.generate_warning_message(violations)
                        if warning:
                            assistant_content = f"{warning}\n\n{assistant_content}"
                    # "log" 模式已经在 validate 方法中记录了日志
            
            await self.history_manager.add_message(
                self.session_id, ChatMessage(role="assistant", content=assistant_content)
            )

            # 更新会话（V3不再使用意图识别）
            await self.session_manager.update_session(
                self.session_id,
                message_count=self.session.message_count + 2,
            )
        except asyncio.CancelledError:
            logger.info("chat.stream.history.save.cancelled", message="保存历史记录被取消")
        except Exception as e:
            logger.warning("chat.stream.history.save.error", message=f"保存历史记录失败: {e}")
    
    def build_response_summary(
        self,
        full_response: str,
        tool_calls: List[Dict[str, Any]],
        todos: List[Any],
        duration_ms: float,
        trace_id: str,
    ) -> Dict[str, Any]:
        """
        构建响应汇总信息（用于日志）
        
        Args:
            full_response: LLM的完整响应
            tool_calls: 工具调用列表
            todos: TODO列表
            duration_ms: 耗时（毫秒）
            trace_id: 追踪ID
            
        Returns:
            汇总信息字典
        """
        import json
        
        # 构建工具调用详细信息
        tool_call_details = []
        if tool_calls:
            for tc in tool_calls:
                func = tc.get("function", {})
                tool_name = func.get("name", "未知")
                tool_args = func.get("arguments", "")
                # 尝试解析arguments（可能是字符串或字典）
                try:
                    if isinstance(tool_args, str):
                        tool_args_parsed = json.loads(tool_args)
                    else:
                        tool_args_parsed = tool_args
                except (json.JSONDecodeError, TypeError):
                    tool_args_parsed = tool_args
                tool_call_details.append({
                    "name": tool_name,
                    "arguments": tool_args_parsed,
                    "id": tc.get("id", "未知")
                })
        
        # 构建响应内容预览
        response_preview = full_response[:10000] if full_response else ""
        if len(full_response) > 10000:
            response_preview += "..."
        
        summary = {
            "trace_id": trace_id,
            "duration_ms": round(duration_ms, 2),
            "response_length": len(full_response),
            "response_preview": response_preview,
            "has_content": bool(full_response.strip()),
            "has_tool_calls": bool(tool_calls),
            "tool_call_count": len(tool_calls) if tool_calls else 0,
            "tool_names": [tc.get("function", {}).get("name", "未知") for tc in tool_calls] if tool_calls else [],
            "tool_call_details": tool_call_details if tool_call_details else None,
            "has_todos": bool(todos),
            "todo_count": len(todos) if todos else 0,
            "todo_preview": [{"content": t.content[:50] + "..." if len(t.content) > 50 else t.content, "status": t.status.value} for t in todos[:3]] if todos else None,
        }
        
        return summary
    
    def log_response_summary(
        self,
        full_response: str,
        tool_calls: List[Dict[str, Any]],
        todos: List[Any],
        duration_ms: float,
        trace_id: str,
    ) -> None:
        """
        记录响应汇总日志
        
        Args:
            full_response: LLM的完整响应
            tool_calls: 工具调用列表
            todos: TODO列表
            duration_ms: 耗时（毫秒）
            trace_id: 追踪ID
        """
        summary = self.build_response_summary(
            full_response=full_response,
            tool_calls=tool_calls,
            todos=todos,
            duration_ms=duration_ms,
            trace_id=trace_id,
        )
        
        logger.info(
            "chat.stream.llm.response.summary",
            message="LLM流输出汇总",
            **summary
        )
        
        # 记录完整响应内容（debug级别，用于详细分析）
        if full_response.strip():
            logger.debug(
                "chat.stream.llm.response.full_content",
                message="LLM完整响应内容",
                trace_id=trace_id,
                full_content=full_response,
                full_length=len(full_response),
            )
        
        # 如果有工具调用，记录工具调用详情
        if tool_calls:
            for idx, tc in enumerate(tool_calls):
                tool_name = tc.get("function", {}).get("name", "未知工具")
                tool_args = tc.get("function", {}).get("arguments", "")
                logger.debug(
                    "chat.stream.llm.tool_call",
                    message=f"工具调用 #{idx + 1}",
                    trace_id=trace_id,
                    tool_name=tool_name,
                    tool_arguments=tool_args[:200] + ("..." if len(tool_args) > 200 else ""),
                )
        
        logger.info(
            "chat.stream.response.sent",
            message="流式聊天响应已发送",
            trace_id=trace_id,
            duration_ms=duration_ms,
            message_length=len(full_response),
            has_todos=bool(todos),
        )

