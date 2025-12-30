"""
任务链数据结构
定义任务链的节点、链和执行顺序
"""

from typing import Any, Optional

from pydantic import BaseModel, Field

from backend.src.modules.intent.detector import IntentResult


class TaskNode(BaseModel):
    """任务节点"""

    tool_name: str = Field(..., description="工具名称")
    params: dict[str, Any] = Field(default_factory=dict, description="工具参数")
    reason: Optional[str] = Field(None, description="执行理由")
    required: bool = Field(default=True, description="是否必需")
    depends_on: list[str] = Field(
        default_factory=list, description="依赖的节点 ID 列表"
    )


class TaskChain(BaseModel):
    """任务链"""

    nodes: list[TaskNode] = Field(default_factory=list, description="任务节点列表")
    execution_order: list[str] = Field(
        default_factory=list, description="执行顺序（节点 ID 列表）"
    )
    check_standard: Optional[str] = Field(
        None, description="检查标准（如何判断问题是否解决）"
    )

    def validate(self) -> tuple[bool, Optional[str]]:
        """
        验证任务链

        Returns:
            (是否有效, 错误信息)
        """
        # 检查节点 ID 唯一性
        node_ids = [f"{i}_{node.tool_name}" for i, node in enumerate(self.nodes)]
        if len(node_ids) != len(set(node_ids)):
            return False, "节点 ID 不唯一"

        # 检查执行顺序中的节点是否存在
        for order_id in self.execution_order:
            if order_id not in node_ids:
                return False, f"执行顺序中引用了不存在的节点: {order_id}"

        # 检查依赖关系
        for i, node in enumerate(self.nodes):
            node_id = f"{i}_{node.tool_name}"
            for dep_id in node.depends_on:
                if dep_id not in node_ids:
                    return False, f"节点 {node_id} 依赖的节点 {dep_id} 不存在"

        return True, None

    def calculate_execution_order(self) -> list[str]:
        """
        计算执行顺序（拓扑排序）

        Returns:
            执行顺序（节点 ID 列表）
        """
        # 生成节点 ID
        node_ids = [f"{i}_{node.tool_name}" for i, node in enumerate(self.nodes)]

        # 构建依赖图
        graph: dict[str, list[str]] = {node_id: [] for node_id in node_ids}
        in_degree: dict[str, int] = {node_id: 0 for node_id in node_ids}

        for i, node in enumerate(self.nodes):
            node_id = node_ids[i]
            for dep_id in node.depends_on:
                if dep_id in graph:
                    graph[dep_id].append(node_id)
                    in_degree[node_id] += 1

        # 拓扑排序
        queue = [node_id for node_id in node_ids if in_degree[node_id] == 0]
        result = []

        while queue:
            node_id = queue.pop(0)
            result.append(node_id)

            for neighbor in graph[node_id]:
                in_degree[neighbor] -= 1
                if in_degree[neighbor] == 0:
                    queue.append(neighbor)

        # 检查是否有循环依赖
        if len(result) != len(node_ids):
            # 有循环依赖，返回简单顺序
            return node_ids

        return result


class TaskChainBuilder:
    """任务链构建器基类"""

    async def build(
        self,
        intent: IntentResult,
        context: dict[str, Any],
        available_tools: list[dict[str, Any]],
    ) -> TaskChain:
        """
        构建任务链

        Args:
            intent: 意图识别结果
            context: 上下文信息
            available_tools: 可用工具列表

        Returns:
            任务链
        """
        raise NotImplementedError

