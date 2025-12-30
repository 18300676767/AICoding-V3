"""
编排模块测试
"""

import pytest

from backend.src.modules.intent.detector import IntentResult, IntentType
from backend.src.modules.orchestrator.task_chain import TaskChain, TaskNode
from backend.src.modules.orchestrator.rule_chain_builder import RuleTaskChainBuilder


def test_task_node():
    """测试任务节点"""
    node = TaskNode(
        tool_name="list_files",
        params={"directory": "."},
        reason="了解项目结构",
    )
    assert node.tool_name == "list_files"
    assert node.params == {"directory": "."}


def test_task_chain():
    """测试任务链"""
    nodes = [
        TaskNode(tool_name="list_files", params={"directory": "."}),
        TaskNode(
            tool_name="read_file",
            params={"file_path": "app.py"},
            depends_on=["0_list_files"],
        ),
    ]

    chain = TaskChain(nodes=nodes)
    assert len(chain.nodes) == 2

    # 验证任务链
    valid, error = chain.validate()
    assert valid is True

    # 计算执行顺序
    order = chain.calculate_execution_order()
    assert len(order) == 2
    assert "0_list_files" in order
    assert "1_read_file" in order


@pytest.mark.asyncio
async def test_rule_chain_builder():
    """测试规则任务链构建器"""
    builder = RuleTaskChainBuilder()

    intent = IntentResult(
        type=IntentType.QUERY,
        confidence=0.8,
        reason="查询意图",
    )

    context = {"workspace_root": "/path/to/workspace"}
    available_tools = [
        {"name": "list_files", "description": "列出文件"},
        {"name": "read_file", "description": "读取文件"},
    ]

    chain = await builder.build(intent, context, available_tools)
    assert len(chain.nodes) > 0
    assert chain.nodes[0].tool_name == "list_files"

