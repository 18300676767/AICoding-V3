"""
Plugin 客户端
用于与 VS Code Plugin 通信
"""

from typing import Any, Dict, Optional

from ..communication.websocket.server import websocket_manager

from ...logger import get_logger

logger = get_logger(__name__)


class PluginClient:
    """Plugin 客户端"""
    
    def __init__(self, client_id: Optional[str] = None):
        self.client_id = client_id
    
    async def call_tool(
        self,
        tool_name: str,
        parameters: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        调用 Plugin 工具
        
        Args:
            tool_name: 工具名称（如 plugin_save_file）
            parameters: 工具参数
            
        Returns:
            工具执行结果
        """
        try:
            # 获取 WebSocket 处理器
            if not self.client_id:
                # 如果没有指定 client_id，使用第一个连接
                connections = websocket_manager.list_connections()
                if not connections:
                    raise Exception("没有可用的 Plugin 连接")
                self.client_id = connections[0]
            
            handler = websocket_manager.get_handler(self.client_id)
            if not handler:
                raise Exception(f"找不到客户端连接: {self.client_id}")
            
            # 发送工具调用请求
            from ..communication.websocket.protocol import MessageType, ToolRequestMessage, create_message
            
            tool_request = ToolRequestMessage(
                tool_name=tool_name,
                parameters=parameters,
            )
            
            message = create_message(
                MessageType.TOOL_REQUEST,
                tool_request.model_dump(),
            )
            
            await handler.send_message(message)
            
            # TODO: 等待响应（需要实现请求-响应匹配机制）
            # 这里暂时返回成功
            logger.info("plugin.client.tool_call", message="调用 Plugin 工具", tool_name=tool_name, client_id=self.client_id)
            return {
                "success": True,
                "message": "工具调用已发送（等待响应）",
            }
        
        except Exception as e:
            logger.error("plugin.client.tool_error", message="Plugin 工具调用失败", tool_name=tool_name, error=str(e), exc_info=True)
            return {
                "success": False,
                "error": str(e),
            }
    
    async def save_file(
        self,
        file_path: str,
        content: str,
        encoding: str = "utf-8",
    ) -> Dict[str, Any]:
        """
        保存文件（转发到 Plugin）
        
        Args:
            file_path: 文件路径
            content: 文件内容
            encoding: 文件编码
            
        Returns:
            保存结果
        """
        try:
            # 获取 WebSocket 处理器
            if not self.client_id:
                connections = websocket_manager.list_connections()
                if not connections:
                    raise Exception("没有可用的 Plugin 连接")
                self.client_id = connections[0]
            
            handler = websocket_manager.get_handler(self.client_id)
            if not handler:
                raise Exception(f"找不到客户端连接: {self.client_id}")
            
            # 发送文件保存请求
            from ..communication.websocket.protocol import FileSaveMessage, MessageType, create_message
            
            file_save = FileSaveMessage(
                file_path=file_path,
                content=content,
                encoding=encoding,
            )
            
            message = create_message(
                MessageType.FILE_SAVE,
                file_save.model_dump(),
            )
            
            await handler.send_message(message)
            
            logger.info("plugin.client.save_file", message="保存文件请求已发送", file_path=file_path, client_id=self.client_id)
            return {
                "success": True,
                "message": "文件保存请求已发送（等待响应）",
            }
        
        except Exception as e:
            logger.error("plugin.client.save_file_error", message="文件保存请求失败", file_path=file_path, error=str(e), exc_info=True)
            return {
                "success": False,
                "error": str(e),
            }


def get_plugin_client(client_id: Optional[str] = None) -> PluginClient:
    """获取 Plugin 客户端"""
    return PluginClient(client_id)

