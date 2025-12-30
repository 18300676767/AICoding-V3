"""
工具管理器
管理所有可用工具，包括图数据库和向量数据库工具
"""

from typing import Any, Optional

from backend.src.logger import get_logger

logger = get_logger(__name__)


class ToolManager:
    """工具管理器"""
    
    def __init__(self):
        """初始化工具管理器"""
        self._tools: dict[str, dict[str, Any]] = {}
        self._initialized = False
    
    def _initialize_tools(self):
        """初始化工具（延迟加载）"""
        if self._initialized:
            return
        
        try:
            # 加载图数据库和向量数据库工具
            from tool.src.modules.registry.graph_tools import get_graph_vector_tools
            
            graph_vector_tools = get_graph_vector_tools()
            for tool_def in graph_vector_tools:
                self._tools[tool_def["name"]] = tool_def
            
            # 加载 Local Service 工具代理
            try:
                from tool.src.modules.registry.local_service_tools import get_local_service_tools
                
                local_service_tools = get_local_service_tools()
                for tool_def in local_service_tools:
                    self._tools[tool_def["name"]] = tool_def
                
                logger.info(
                    "tool.manager.local_service_tools.loaded",
                    message="Local Service工具代理已加载",
                    tool_count=len(local_service_tools),
                    tool_names=[t["name"] for t in local_service_tools]
                )
            except Exception as e:
                logger.warning(
                    "tool.manager.local_service_tools.error",
                    message="Local Service工具代理加载失败（可能Local Service未启动）",
                    error=str(e)
                )
            
            # 注意：场景化工具（code_generation_tool, code_analysis_tool, qa_tool）不注册为LLM可调用工具
            # 它们仅用于构建场景化提示词，不应被LLM调用
            # LLM应该直接调用实际工具（query_ast_structure, read_file, apply_code_changes等）
            
            logger.info(
                "tool.manager.initialized",
                message="工具管理器初始化完成",
                tool_count=len(self._tools),
                tool_names=list(self._tools.keys())
            )
            self._initialized = True
        except Exception as e:
            logger.warning(
                "tool.manager.init.error",
                message="工具管理器初始化失败",
                error=str(e)
            )
    
    def get_tools_for_llm(self) -> list[dict[str, Any]]:
        """
        获取暴露给LLM的工具列表（Function Calling格式）
        
        Returns:
            工具定义列表（OpenAI Function Calling格式）
        """
        self._initialize_tools()
        
        tools_for_llm = []
        for tool_name, tool_def in self._tools.items():
            tools_for_llm.append({
                "type": "function",
                "function": {
                    "name": tool_def["name"],
                    "description": tool_def["description"],
                    "parameters": tool_def["parameters"],
                }
            })
        
        return tools_for_llm
    
    async def execute_tool(
        self,
        tool_name: str,
        arguments: dict[str, Any],
        workspace_root: str | None = None,
    ) -> dict[str, Any]:
        """
        执行工具
        
        Args:
            tool_name: 工具名称
            arguments: 工具参数
            workspace_root: 工作区根目录（可选，用于Local Service工具）
            
        Returns:
            工具执行结果
        """
        self._initialize_tools()
        
        if tool_name not in self._tools:
            raise ValueError(f"工具不存在: {tool_name}")
        
        tool_def = self._tools[tool_name]
        handler = tool_def["handler"]
        
        try:
            # 调用工具处理函数
            # 对于Local Service工具，需要传递工具名和workspace_root
            if "handler_tool_name" in tool_def:
                # Local Service工具：传递工具名和workspace_root
                tool_name_for_call = tool_def["handler_tool_name"]
                result = await handler(tool_name_for_call, arguments, workspace_root)
            else:
                # 图数据库工具：直接调用（如果需要workspace_root，从arguments中获取或使用传入的）
                if workspace_root and "workspace_root" not in arguments:
                    arguments["workspace_root"] = workspace_root
                result = await handler(**arguments)
            
            return result
        except Exception as e:
            logger.error(
                "tool.manager.execute.error",
                message=f"工具执行失败: {tool_name}",
                error=str(e),
                tool_name=tool_name,
                arguments=arguments,
                exc_info=True,
            )
            raise
    
    def get_tool_handler(self, tool_name: str) -> Optional[Any]:
        """
        获取工具处理函数
        
        Args:
            tool_name: 工具名称
            
        Returns:
            工具处理函数，如果不存在则返回None
        """
        self._initialize_tools()
        tool_def = self._tools.get(tool_name)
        return tool_def["handler"] if tool_def else None


# 全局工具管理器实例
_tool_manager: Optional[ToolManager] = None


def get_tool_manager() -> ToolManager:
    """获取工具管理器实例（单例）"""
    global _tool_manager
    if _tool_manager is None:
        _tool_manager = ToolManager()
    return _tool_manager

