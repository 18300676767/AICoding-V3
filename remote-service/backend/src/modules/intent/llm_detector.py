"""
LLM 意图识别器
使用 LLM 进行意图识别（主要方案）
"""

import json
from typing import Any, Optional

from backend.src.logger import get_logger
from model.src.modules.adapter.base import LLMAdapter
from model.src.modules.adapter.factory import LLMAdapterFactory

from .detector import IntentDetector, IntentResult, IntentType

logger = get_logger(__name__)


class LLMIntentDetector(IntentDetector):
    """LLM 意图识别器"""

    def __init__(self, llm_adapter: Optional[LLMAdapter] = None):
        """
        初始化 LLM 意图识别器

        Args:
            llm_adapter: LLM 适配器，如果为 None 则延迟初始化（在第一次使用时创建）
        """
        self.llm_adapter = llm_adapter
        self._llm_adapter_initialized = llm_adapter is not None

    def _get_llm_adapter(self) -> Optional[LLMAdapter]:
        """
        获取 LLM 适配器（延迟初始化）

        Returns:
            LLM 适配器，如果未配置则返回 None
        """
        if not self._llm_adapter_initialized:
            try:
                self.llm_adapter = LLMAdapterFactory.get_default()
                self._llm_adapter_initialized = True
            except ValueError:
                # LLM 未配置，返回 None
                self.llm_adapter = None
                self._llm_adapter_initialized = True
        return self.llm_adapter

    async def detect(
        self,
        message: str,
        context: Optional[dict] = None,
    ) -> IntentResult:
        """
        使用 LLM 识别意图

        Args:
            message: 用户消息
            context: 上下文信息（工作区、用户画像、对话历史等）

        Returns:
            意图识别结果
        """
        # 延迟初始化 LLM 适配器
        llm_adapter = self._get_llm_adapter()
        if not llm_adapter:
            # LLM 未配置，直接降级到规则匹配
            from .rule_detector import RuleIntentDetector
            rule_detector = RuleIntentDetector()
            result = await rule_detector.detect(message, context)
            result.reason = "LLM 未配置，使用规则匹配: " + result.reason
            return result

        try:
            # 构建意图识别提示词
            prompt = self._build_intent_detection_prompt(message, context)

            # 调用 LLM
            messages = [{"role": "user", "content": prompt}]
            response = await llm_adapter.chat(
                messages=messages,
                temperature=0.3,  # 使用较低温度以获得更稳定的结果
                max_tokens=500,
            )

            # 解析 LLM 响应
            result = self._parse_llm_response(response.message)

            logger.info(
                "intent.detected",
                message=f"LLM 识别意图: {result.type} (置信度: {result.confidence})",
                intent=result.type,
                confidence=result.confidence,
                reason=result.reason,
            )

            return result
        except Exception as e:
            logger.error("intent.llm.error", message=str(e), exc_info=True)
            # 降级到规则匹配
            from .rule_detector import RuleIntentDetector

            rule_detector = RuleIntentDetector()
            result = await rule_detector.detect(message, context)
            result.reason = f"LLM 识别失败，使用规则匹配: {result.reason}"
            return result

    def _build_intent_detection_prompt(
        self, message: str, context: Optional[dict] = None
    ) -> str:
        """
        构建意图识别提示词

        Args:
            message: 用户消息
            context: 上下文信息

        Returns:
            提示词字符串
        """
        parts = []

        parts.append(
            """你是一个专业的意图识别助手。请分析用户消息，识别其真实意图。

## 意图类型定义
- QUERY: 查询信息（询问项目信息、文件数量、路径、技术栈、功能等）
- ANALYZE: 分析问题（代码审查、问题诊断、架构分析、性能分析等）
- GENERATE: 生成代码（创建新文件、添加功能、实现需求等）
- MODIFY: 修改代码（修改现有文件、重构、优化、修复等）
- ASKING: 纯问答（解释、说明、建议等，不涉及代码操作）
- OTHER: 其他（寒暄、闲聊、无法明确分类等）

## 用户消息
"{message}"

## 分析要求
1. 仔细分析用户消息的真实意图，不要被表面词汇误导
2. 考虑上下文和隐含需求
3. 对于模糊的查询（如"项目功能有哪些"），应识别为 QUERY，并理解需要主动探索项目
4. 对于"review"、"分析"等词，需要判断是查询信息还是分析问题
5. 考虑用户可能的真实需求，而不仅仅是字面意思

## 输出格式（JSON）
{{
  "type": "QUERY|ANALYZE|GENERATE|MODIFY|ASKING|OTHER",
  "confidence": 0.0-1.0,
  "reason": "判断理由（中文）",
  "requiresExploration": true/false,
  "suggestedTools": ["tool1", "tool2"],
  "methodology": "PDCA|5W2H|Agile|custom"
}}

请直接输出 JSON，不要包含任何解释性文字。"""
        )

        # 添加上下文信息
        if context:
            if context.get("user_profile"):
                parts.append(f"\n## 用户画像\n{self._format_user_profile(context['user_profile'])}")

            if context.get("conversation_history"):
                parts.append(
                    f"\n## 对话历史\n{self._format_conversation_history(context['conversation_history'])}"
                )

        return "\n".join(parts).format(message=message)

    def _format_user_profile(self, profile: dict) -> str:
        """格式化用户画像"""
        parts = []
        if profile.get("communication_style"):
            parts.append(f"- 沟通风格: {profile['communication_style']}")
        if profile.get("preferred_methodology"):
            parts.append(f"- 偏好方法论: {profile['preferred_methodology']}")
        return "\n".join(parts)

    def _format_conversation_history(self, history: list[dict]) -> str:
        """格式化对话历史"""
        parts = []
        for msg in history[-5:]:  # 只显示最近5条
            role = msg.get("role", "user")
            content = msg.get("content", "")[:100]  # 限制长度
            parts.append(f"- {role}: {content}")
        return "\n".join(parts)

    def _parse_llm_response(self, response_text: str) -> IntentResult:
        """
        解析 LLM 响应

        Args:
            response_text: LLM 响应文本

        Returns:
            意图识别结果
        """
        try:
            # 尝试提取 JSON
            json_str = response_text.strip()
            # 移除可能的代码块标记
            if json_str.startswith("```"):
                json_str = json_str.split("```")[1]
                if json_str.startswith("json"):
                    json_str = json_str[4:]
            json_str = json_str.strip()

            data = json.loads(json_str)

            # 验证和转换
            intent_type_str = data.get("type", "ASKING")
            try:
                intent_type = IntentType(intent_type_str)
            except ValueError:
                intent_type = IntentType.ASKING

            return IntentResult(
                type=intent_type,
                confidence=float(data.get("confidence", 0.5)),
                reason=data.get("reason", "LLM 识别结果"),
                requires_exploration=bool(data.get("requiresExploration", False)),
                suggested_tools=data.get("suggestedTools", []),
                methodology=data.get("methodology"),
            )
        except (json.JSONDecodeError, KeyError, ValueError) as e:
            logger.warn("intent.parse.error", message=f"解析 LLM 响应失败: {e}")
            # 返回默认结果
            return IntentResult(
                type=IntentType.ASKING,
                confidence=0.3,
                reason=f"解析失败: {str(e)}",
            )

