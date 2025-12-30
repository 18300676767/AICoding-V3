"""
能力执行器
执行能力，根据能力类型调用相应的执行机制
"""

from typing import Any, Dict, List
from backend.src.logger import get_logger
from backend.src.modules.capability.models import CapabilityDefinition, CapabilityType
from backend.src.modules.capability.registry import CapabilityRegistry
from backend.src.modules.tool.manager import ToolManager

logger = get_logger(__name__)


class CapabilityExecutor:
    """能力执行器"""
    
    def __init__(self, registry: CapabilityRegistry, tool_manager: ToolManager):
        """
        初始化能力执行器
        
        Args:
            registry: 能力注册表
            tool_manager: 工具管理器
        """
        self.registry = registry
        self.tool_manager = tool_manager
    
    async def execute(
        self,
        capability_id: str,
        context: Dict[str, Any],
        **kwargs: Any
    ) -> Dict[str, Any]:
        """
        执行能力
        
        Args:
            capability_id: 能力ID
            context: 执行上下文（包含workspace_root、user_query等）
            **kwargs: 其他参数
            
        Returns:
            执行结果
        """
        capability = self.registry.get(capability_id)
        if not capability:
            raise ValueError(f"能力不存在: {capability_id}")
        
        logger.info(
            "capability.executor.execute.start",
            message="开始执行能力",
            capability_id=capability_id,
            capability_type=capability.capability_type.value
        )
        
        # 根据能力类型选择执行方式
        try:
            if capability.capability_type == CapabilityType.TOOL:
                result = await self._execute_tool_capability(capability, context, **kwargs)
            elif capability.capability_type == CapabilityType.TOOL_SET:
                result = await self._execute_tool_set_capability(capability, context, **kwargs)
            elif capability.capability_type == CapabilityType.LLM_CAPABILITY:
                result = await self._execute_llm_capability(capability, context, **kwargs)
            elif capability.capability_type == CapabilityType.COMPOSITE:
                result = await self._execute_composite_capability(capability, context, **kwargs)
            elif capability.capability_type == CapabilityType.METHODOLOGY:
                result = await self._execute_methodology_capability(capability, context, **kwargs)
            else:
                raise ValueError(f"不支持的能力类型: {capability.capability_type}")
            
            logger.info(
                "capability.executor.execute.success",
                message="能力执行成功",
                capability_id=capability_id
            )
            
            return {
                "success": True,
                "capability_id": capability_id,
                "result": result
            }
            
        except Exception as e:
            logger.error(
                "capability.executor.execute.error",
                message=f"能力执行失败: {str(e)}",
                capability_id=capability_id,
                exc_info=True
            )
            return {
                "success": False,
                "capability_id": capability_id,
                "error": str(e)
            }
    
    async def _execute_tool_capability(
        self,
        capability: CapabilityDefinition,
        context: Dict[str, Any],
        **kwargs: Any
    ) -> Dict[str, Any]:
        """
        执行工具能力
        
        Args:
            capability: 能力定义
            context: 执行上下文
            **kwargs: 其他参数
            
        Returns:
            工具执行结果
        """
        impl = capability.implementation.get_implementation()
        if not impl or not hasattr(impl, 'tool_name'):
            raise ValueError("工具能力实现无效")
        
        tool_name = impl.tool_name
        workspace_root = context.get("workspace_root")
        
        # 构建工具参数
        tool_args = kwargs.copy()
        if workspace_root and "workspace_root" not in tool_args:
            tool_args["workspace_root"] = workspace_root
        
        # 调用工具管理器执行工具
        result = await self.tool_manager.execute_tool(
            tool_name=tool_name,
            arguments=tool_args,
            workspace_root=workspace_root
        )
        
        return result
    
    async def _execute_tool_set_capability(
        self,
        capability: CapabilityDefinition,
        context: Dict[str, Any],
        **kwargs: Any
    ) -> Dict[str, Any]:
        """
        执行工具组合能力
        
        Args:
            capability: 能力定义
            context: 执行上下文
            **kwargs: 其他参数
            
        Returns:
            工具组合执行结果
        """
        impl = capability.implementation.get_implementation()
        if not impl or not hasattr(impl, 'tools'):
            raise ValueError("工具组合能力实现无效")
        
        tools = impl.tools
        execution_strategy = impl.execution_strategy
        workspace_root = context.get("workspace_root")
        
        results = []
        
        if execution_strategy == "sequential":
            # 顺序执行
            for tool_config in sorted(tools, key=lambda x: x.get("order", 0)):
                tool_name = tool_config.get("tool_name")
                tool_args = tool_config.get("arguments", {})
                tool_args.update(kwargs)
                
                if workspace_root and "workspace_root" not in tool_args:
                    tool_args["workspace_root"] = workspace_root
                
                result = await self.tool_manager.execute_tool(
                    tool_name=tool_name,
                    arguments=tool_args,
                    workspace_root=workspace_root
                )
                results.append({
                    "tool_name": tool_name,
                    "result": result
                })
        else:
            # 并行执行（这里简化处理，实际可以使用asyncio.gather）
            import asyncio
            tasks = []
            
            for tool_config in tools:
                tool_name = tool_config.get("tool_name")
                tool_args = tool_config.get("arguments", {})
                tool_args.update(kwargs)
                
                if workspace_root and "workspace_root" not in tool_args:
                    tool_args["workspace_root"] = workspace_root
                
                task = self.tool_manager.execute_tool(
                    tool_name=tool_name,
                    arguments=tool_args,
                    workspace_root=workspace_root
                )
                tasks.append((tool_name, task))
            
            # 等待所有任务完成
            for tool_name, task in tasks:
                result = await task
                results.append({
                    "tool_name": tool_name,
                    "result": result
                })
        
        return {
            "strategy": execution_strategy,
            "results": results
        }
    
    async def _execute_llm_capability(
        self,
        capability: CapabilityDefinition,
        context: Dict[str, Any],
        **kwargs: Any
    ) -> Dict[str, Any]:
        """
        执行LLM能力
        
        Args:
            capability: 能力定义
            context: 执行上下文
            **kwargs: 其他参数
            
        Returns:
            LLM执行结果
        """
        # TODO: 实现LLM能力执行
        # 1. 加载提示词模块
        # 2. 构建LLM请求
        # 3. 调用LLM
        # 4. 返回结果
        
        logger.warning(
            "capability.executor.execute_llm.not_implemented",
            message="LLM能力执行尚未实现",
            capability_id=capability.metadata.capability_id
        )
        
        return {
            "message": "LLM能力执行尚未实现",
            "capability_id": capability.metadata.capability_id
        }
    
    async def _execute_composite_capability(
        self,
        capability: CapabilityDefinition,
        context: Dict[str, Any],
        **kwargs: Any
    ) -> Dict[str, Any]:
        """
        执行复合能力
        
        Args:
            capability: 能力定义
            context: 执行上下文
            **kwargs: 其他参数
            
        Returns:
            复合能力执行结果
        """
        impl = capability.implementation.get_implementation()
        if not impl or not hasattr(impl, 'capabilities'):
            raise ValueError("复合能力实现无效")
        
        sub_capabilities = impl.capabilities
        results = []
        
        # 按依赖顺序执行子能力
        for sub_cap_config in sorted(sub_capabilities, key=lambda x: x.get("order", 0)):
            sub_capability_id = sub_cap_config.get("capability_id")
            
            # 检查依赖是否满足
            depends_on = sub_cap_config.get("depends_on", [])
            for dep_id in depends_on:
                # 检查依赖是否已执行
                dep_result = next((r for r in results if r.get("capability_id") == dep_id), None)
                if not dep_result or not dep_result.get("success"):
                    logger.warning(
                        "capability.executor.execute_composite.dependency_failed",
                        message="依赖能力执行失败",
                        capability_id=sub_capability_id,
                        dependency_id=dep_id
                    )
            
            # 执行子能力
            result = await self.execute(
                capability_id=sub_capability_id,
                context=context,
                **kwargs
            )
            
            results.append({
                "capability_id": sub_capability_id,
                **result
            })
        
        return {
            "composite": True,
            "results": results
        }
    
    async def _execute_methodology_capability(
        self,
        capability: CapabilityDefinition,
        context: Dict[str, Any],
        **kwargs: Any
    ) -> Dict[str, Any]:
        """
        执行方法论能力
        
        Args:
            capability: 能力定义
            context: 执行上下文
            **kwargs: 其他参数
            
        Returns:
            方法论能力执行结果
        """
        # TODO: 实现方法论能力执行
        # 1. 解析工作流程
        # 2. 按阶段执行
        # 3. 应用方法论规则（如PDCA、5W2H）
        
        logger.warning(
            "capability.executor.execute_methodology.not_implemented",
            message="方法论能力执行尚未实现",
            capability_id=capability.metadata.capability_id
        )
        
        return {
            "message": "方法论能力执行尚未实现",
            "capability_id": capability.metadata.capability_id
        }

