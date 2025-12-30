"""
流式聊天LLM调用处理器
负责处理LLM流式调用的核心逻辑
"""

from typing import List, Dict, Any, Optional, AsyncGenerator

from backend.src.logger import get_logger

logger = get_logger(__name__)


class StreamLLMHandler:
    """流式LLM调用处理器"""
    
    def __init__(
        self,
        llm_adapter,
        normalized_model: str,
        tools: Optional[List[Dict[str, Any]]],
        chat_request,
    ):
        """
        初始化LLM处理器
        
        Args:
            llm_adapter: LLM适配器
            normalized_model: 规范化后的模型名称
            tools: 工具列表
            chat_request: 聊天请求
        """
        self.llm_adapter = llm_adapter
        self.normalized_model = normalized_model
        self.tools = tools
        self.chat_request = chat_request
    
    async def stream_llm_response(
        self,
        messages: List[Dict[str, Any]],
        tool_choice: Optional[str] = None,
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """
        流式调用LLM并收集响应和工具调用
        
        Args:
            messages: 消息列表
            tool_choice: 工具选择策略
            
        Yields:
            流式响应块（包含content和tool_calls）
        """
        async for chunk in self.llm_adapter.chat_stream(
            messages=messages,
            model=self.normalized_model,
            temperature=self.chat_request.temperature,
            max_tokens=self.chat_request.max_tokens,
            tools=self.tools,
            tool_choice=tool_choice or "auto",
        ):
            yield {
                "content": chunk.content,
                "tool_calls": chunk.tool_calls,
                "done": chunk.done,
            }
    
    def collect_tool_calls(
        self,
        chunk: Dict[str, Any],
        tool_calls: List[Dict[str, Any]],
        tool_call_arguments: Dict[str, Dict[str, Any]],
    ) -> None:
        """
        收集工具调用（合并流式参数）
        
        Args:
            chunk: 流式响应块
            tool_calls: 工具调用列表（会被更新）
            tool_call_arguments: 工具调用参数字典（用于合并流式参数）
        """
        if not chunk.get("tool_calls"):
            return
        
        logger.info(
            "chat.stream.tool_call.detected",
            message="检测到工具调用",
            tool_calls=chunk["tool_calls"],
        )
        
        for tc in chunk["tool_calls"]:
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
                
                # 合并参数（流式接收）
                if tool_args_str:
                    tool_call_arguments[tool_id]["function"]["arguments"] += tool_args_str

