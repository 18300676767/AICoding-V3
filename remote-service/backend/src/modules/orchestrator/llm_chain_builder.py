"""
LLM 任务链构建器
使用 LLM 构建任务链（主要方案）
"""

import json
from typing import Any

from backend.src.logger import get_logger
from backend.src.modules.intent.detector import IntentResult
from model.src.modules.adapter.base import LLMAdapter
from model.src.modules.adapter.factory import LLMAdapterFactory

from .task_chain import TaskChain, TaskChainBuilder, TaskNode

logger = get_logger(__name__)


class LLMTaskChainBuilder(TaskChainBuilder):
    """LLM 任务链构建器"""

    def __init__(self, llm_adapter: LLMAdapter | None = None):
        """
        初始化 LLM 任务链构建器

        Args:
            llm_adapter: LLM 适配器，如果为 None 则延迟初始化（在第一次使用时创建）
        """
        self.llm_adapter = llm_adapter
        self._llm_adapter_initialized = llm_adapter is not None

    async def build(
        self,
        intent: IntentResult,
        context: dict[str, Any],
        available_tools: list[dict[str, Any]],
    ) -> TaskChain:
        """
        使用 LLM 构建任务链

        Args:
            intent: 意图识别结果
            context: 上下文信息
            available_tools: 可用工具列表

        Returns:
            任务链
        """
        try:
            # 构建提示词
            prompt = self._build_task_chain_prompt(intent, context, available_tools)

            # 调用 LLM
            messages = [{"role": "user", "content": prompt}]
            response = await llm_adapter.chat(
                messages=messages,
                temperature=0.3,
                max_tokens=2000,
            )

            # 解析 LLM 响应
            chain = self._parse_llm_response(response.message, available_tools)

            logger.info(
                "task_chain.built",
                message=f"LLM 构建任务链: {len(chain.nodes)} 个节点",
                node_count=len(chain.nodes),
            )

            return chain
        except Exception as e:
            logger.error("task_chain.llm.error", message=str(e), exc_info=True)
            # 降级到规则构建
            from .rule_chain_builder import RuleTaskChainBuilder

            rule_builder = RuleTaskChainBuilder()
            return rule_builder.build(intent, context, available_tools)

    def _build_task_chain_prompt(
        self,
        intent: IntentResult,
        context: dict[str, Any],
        available_tools: list[dict[str, Any]],
    ) -> str:
        """构建任务链提示词"""
        parts = []

        parts.append(
            f"""你是一个专业的任务链构建助手。根据用户意图和上下文，构建合理的工具调用任务链。

## 用户意图
- 类型: {intent.type}
- 置信度: {intent.confidence}
- 理由: {intent.reason or '未知'}
- 需要主动探索: {intent.requires_exploration}
{f"- 建议方法论: {intent.methodology}" if intent.methodology else ""}

## 用户消息
"{context.get('message', '')}"

## 上下文信息
- 工作区根目录: {context.get('workspace_root', '.')}
- 是否有文件路径: {'是' if context.get('file_path') else '否'}
{f"- 文件路径: {context['file_path']}" if context.get('file_path') else ''}
- 是修改操作: {'是' if context.get('is_modification') else '否'}

## 可用工具列表（只能使用以下工具，工具名必须完全匹配）
"""
        )

        for i, tool in enumerate(available_tools):
            tool_name = tool.get("name", "")
            description = tool.get("description", "无描述")
            params = tool.get("parameters", {})
            required = params.get("required", [])
            parts.append(
                f"{i + 1}. **{tool_name}**\n   - 描述: {description}\n   - 参数: {json.dumps(params, ensure_ascii=False)}\n   - 必需参数: {', '.join(required) if required else '无'}"
            )

        parts.append(
            """
**⚠️ 重要约束（必须严格遵守）**：
1. **只能使用上面列出的工具**，工具名必须完全匹配（区分大小写）
2. 如果需要的功能没有对应工具，请使用最接近的工具或组合多个工具来实现
3. **绝对不要**生成不存在的工具名

## 构建要求
1. 根据用户意图和消息，判断需要哪些工具（**只能从上面的可用工具列表中选择**）
2. 考虑工具之间的依赖关系
3. 遵循用户偏好的方法论
4. 不要等待用户提供信息，主动探索

## 输出格式（JSON）
{
  "nodes": [
    {
      "toolName": "list_files",
      "params": { "directory": ".", "recursive": false },
      "reason": "Plan: 了解项目结构",
      "required": true,
      "dependsOn": []
    }
  ],
  "executionOrder": ["list_files_0"]
}

请直接输出 JSON，不要包含任何解释性文字。"""
        )

        return "\n".join(parts)

    def _parse_llm_response(
        self, response_text: str, available_tools: list[dict[str, Any]]
    ) -> TaskChain:
        """解析 LLM 响应"""
        try:
            # 提取 JSON
            json_str = response_text.strip()
            if json_str.startswith("```"):
                json_str = json_str.split("```")[1]
                if json_str.startswith("json"):
                    json_str = json_str[4:]
            json_str = json_str.strip()

            data = json.loads(json_str)

            # 构建任务节点
            nodes: list[TaskNode] = []
            for i, node_data in enumerate(data.get("nodes", [])):
                tool_name = node_data.get("toolName", "")
                # 验证工具是否存在
                tool_names = [t.get("name") for t in available_tools]
                if tool_name not in tool_names:
                    logger.warn(
                        "task_chain.invalid_tool",
                        f"工具 {tool_name} 不在可用工具列表中，跳过",
                    )
                    continue

                node = TaskNode(
                    tool_name=tool_name,
                    params=node_data.get("params", {}),
                    reason=node_data.get("reason"),
                    required=node_data.get("required", True),
                    depends_on=node_data.get("dependsOn", []),
                )
                nodes.append(node)

            # 生成执行顺序
            execution_order = data.get("executionOrder", [])
            if not execution_order:
                # 如果没有提供，计算执行顺序
                chain = TaskChain(nodes=nodes)
                execution_order = chain.calculate_execution_order()

            chain = TaskChain(nodes=nodes, execution_order=execution_order)

            # 验证任务链
            valid, error = chain.validate()
            if not valid:
                logger.warn("task_chain.validation.failed", message=f"任务链验证失败: {error}")

            return chain
        except (json.JSONDecodeError, KeyError, ValueError) as e:
            logger.error("task_chain.parse.error", message=f"解析 LLM 响应失败: {e}")
            # 返回空任务链
            return TaskChain(nodes=[], execution_order=[])

