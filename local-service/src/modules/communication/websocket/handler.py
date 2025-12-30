"""
WebSocket 消息处理器
处理来自 Plugin 和 Remote Service 的 WebSocket 消息
"""

import json
from typing import Any, Dict, Optional

from fastapi import WebSocket

from .protocol import (
    FileSaveMessage,
    MessageType,
    ToolRequestMessage,
    ToolResponseMessage,
    WebSocketMessage,
    create_message,
)

from ...tools.executor import tool_executor
from ...tools.types import ToolContext

from src.logger import get_logger

logger = get_logger(__name__)


class WebSocketHandler:
    """WebSocket 消息处理器"""
    
    def __init__(self, websocket: WebSocket):
        self.websocket = websocket
        self.client_id: Optional[str] = None
    
    async def handle_message(self, message: str) -> Optional[WebSocketMessage]:
        """
        处理接收到的消息
        
        Args:
            message: 消息字符串（JSON 格式）
            
        Returns:
            响应消息（如果需要）
        """
        try:
            # 解析消息
            data = json.loads(message)
            ws_message = WebSocketMessage(**data)
            
            logger.info("websocket.handler.received", message="收到消息", message_type=ws_message.type, message_id=ws_message.id)
            
            # 根据消息类型处理
            if ws_message.type == MessageType.TOOL_REQUEST:
                return await self._handle_tool_request(ws_message)
            elif ws_message.type == MessageType.FILE_SAVE:
                return await self._handle_file_save(ws_message)
            elif ws_message.type == MessageType.PING:
                return await self._handle_ping(ws_message)
            else:
                logger.warning("websocket.handler.unknown_type", message="未知消息类型", message_type=ws_message.type)
                return create_message(
                    MessageType.ERROR,
                    {"error": f"未知消息类型: {ws_message.type}"},
                    msg_id=ws_message.id,
                )
        
        except json.JSONDecodeError as e:
            logger.error("websocket.handler.json_error", message="JSON 解析失败", error=str(e))
            return create_message(
                MessageType.ERROR,
                {"error": f"JSON 解析失败: {str(e)}"},
            )
        except Exception as e:
            logger.error("websocket.handler.error", message="消息处理失败", error=str(e), exc_info=True)
            return create_message(
                MessageType.ERROR,
                {"error": f"消息处理失败: {str(e)}"},
            )
    
    async def _handle_tool_request(self, message: WebSocketMessage) -> WebSocketMessage:
        """处理工具调用请求"""
        try:
            tool_request = ToolRequestMessage(**message.data)
            
            # 构建执行上下文
            context = ToolContext(
                workspace_root=message.data.get("context", {}).get("workspace_root", ""),
                user_id=message.data.get("context", {}).get("user_id"),
                session_id=message.data.get("context", {}).get("session_id"),
                request_id=message.id,
            )
            
            # 执行工具
            result = await tool_executor.execute(
                tool_name=tool_request.tool_name,
                parameters=tool_request.parameters,
                context=context,
            )
            
            # 构建响应
            tool_response = ToolResponseMessage(
                success=result.success,
                data=result.data,
                error=result.error,
                metadata=result.metadata,
            )
            
            return create_message(
                MessageType.TOOL_RESPONSE,
                tool_response.model_dump(),
                msg_id=message.id,
            )
        
        except Exception as e:
            logger.error("websocket.handler.tool_error", message="工具调用失败", error=str(e), exc_info=True)
            return create_message(
                MessageType.TOOL_RESPONSE,
                {
                    "success": False,
                    "error": f"工具调用失败: {str(e)}",
                },
                msg_id=message.id,
            )
    
    async def _handle_file_save(self, message: WebSocketMessage) -> WebSocketMessage:
        """处理文件保存请求（转发到 Plugin）"""
        try:
            file_save = FileSaveMessage(**message.data)
            
            # TODO: 转发到 Plugin（通过 Plugin 代理）
            # 这里暂时直接保存到本地文件系统
            from src.modules.file_system.writer import FileWriter
            writer = FileWriter()
            success, error, actual_path = await writer.write_file(
                file_save.file_path,
                file_save.content,
                encoding=file_save.encoding,
            )
            
            if success:
                return create_message(
                    MessageType.FILE_SAVE_RESPONSE,
                    {
                        "success": True,
                        "file_path": actual_path,
                    },
                    msg_id=message.id,
                )
            else:
                return create_message(
                    MessageType.FILE_SAVE_RESPONSE,
                    {
                        "success": False,
                        "error": error,
                    },
                    msg_id=message.id,
                )
        
        except Exception as e:
            logger.error("websocket.handler.file_save_error", message="文件保存失败", error=str(e), exc_info=True)
            return create_message(
                MessageType.FILE_SAVE_RESPONSE,
                {
                    "success": False,
                    "error": f"文件保存失败: {str(e)}",
                },
                msg_id=message.id,
            )
    
    async def _handle_ping(self, message: WebSocketMessage) -> WebSocketMessage:
        """处理心跳消息"""
        return create_message(
            MessageType.PONG,
            {},
            msg_id=message.id,
        )
    
    async def send_message(self, message: WebSocketMessage):
        """发送消息"""
        try:
            await self.websocket.send_json(message.model_dump())
            logger.debug("websocket.handler.sent", message="发送消息", message_type=message.type, message_id=message.id)
        except Exception as e:
            logger.error("websocket.handler.send_error", message="发送消息失败", error=str(e), exc_info=True)

