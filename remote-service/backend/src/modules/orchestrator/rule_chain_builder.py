"""
规则任务链构建器
基于规则和模板构建任务链（降级方案）
"""

from typing import Any

from backend.src.logger import get_logger
from backend.src.modules.intent.detector import IntentResult, IntentType

from .task_chain import TaskChain, TaskChainBuilder, TaskNode

logger = get_logger(__name__)


class RuleTaskChainBuilder(TaskChainBuilder):
    """规则任务链构建器"""

    async def build(
        self,
        intent: IntentResult,
        context: dict[str, Any],
        available_tools: list[dict[str, Any]],
    ) -> TaskChain:
        """
        基于规则构建任务链

        Args:
            intent: 意图识别结果
            context: 上下文信息
            available_tools: 可用工具列表

        Returns:
            任务链
        """
        nodes: list[TaskNode] = []
        workspace_root = context.get("workspace_root", ".")

        # 根据意图类型构建任务链
        if intent.type == IntentType.QUERY:
            # 查询类：先列出文件，再读取关键文件
            nodes.append(
                TaskNode(
                    tool_name="list_files",
                    params={"directory": workspace_root, "recursive": False},
                    reason="了解项目结构",
                )
            )
        elif intent.type == IntentType.ANALYZE:
            # 分析类：先列出文件，再分析代码
            nodes.append(
                TaskNode(
                    tool_name="list_files",
                    params={"directory": workspace_root, "recursive": True},
                    reason="获取项目文件列表",
                )
            )
            nodes.append(
                TaskNode(
                    tool_name="analyze_code_structure",
                    params={"workspace_root": workspace_root},
                    reason="分析代码结构",
                    depends_on=[f"0_list_files"],
                )
            )
        elif intent.type == IntentType.GENERATE:
            # 生成类：先探索项目，再生成代码
            nodes.append(
                TaskNode(
                    tool_name="list_files",
                    params={"directory": workspace_root, "recursive": False},
                    reason="了解项目结构和技术栈",
                )
            )
            nodes.append(
                TaskNode(
                    tool_name="understand_project",
                    params={"workspace_root": workspace_root},
                    reason="理解项目需求和架构",
                    depends_on=[f"0_list_files"],
                )
            )
        elif intent.type == IntentType.MODIFY:
            # 修改类：先读取文件，再修改
            file_path = context.get("file_path")
            if file_path:
                nodes.append(
                    TaskNode(
                        tool_name="read_file",
                        params={"file_path": file_path},
                        reason="读取要修改的文件",
                    )
                )

        # 生成执行顺序
        execution_order = [f"{i}_{node.tool_name}" for i, node in enumerate(nodes)]

        chain = TaskChain(nodes=nodes, execution_order=execution_order)
        return chain

