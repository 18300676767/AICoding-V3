"""
规则匹配意图识别器
基于关键词和规则进行意图识别（降级方案）
"""

import re
from typing import Optional

from backend.src.logger import get_logger

from .detector import IntentDetector, IntentResult, IntentType

logger = get_logger(__name__)


class RuleIntentDetector(IntentDetector):
    """规则匹配意图识别器"""

    # 关键词模式
    QUERY_KEYWORDS = [
        r"查询|查看|显示|列出|有哪些|是什么|怎么|如何|为什么",
        r"list|show|display|query|what|how|why|where|when",
        r"项目.*信息|文件.*数量|路径|技术栈|功能",
    ]

    ANALYZE_KEYWORDS = [
        r"分析|审查|检查|诊断|评估|review|analyze|check|diagnose|evaluate",
        r"代码.*问题|性能.*问题|架构.*分析|问题.*诊断",
    ]

    GENERATE_KEYWORDS = [
        r"生成|创建|新建|添加|实现|写|generate|create|new|add|implement|write",
        r"创建.*文件|添加.*功能|实现.*需求|生成.*代码",
    ]

    MODIFY_KEYWORDS = [
        r"修改|更新|优化|重构|修复|改|modify|update|optimize|refactor|fix|change",
        r"修改.*文件|更新.*代码|优化.*性能|重构.*代码|修复.*bug",
    ]

    ASKING_KEYWORDS = [
        r"解释|说明|介绍|建议|推荐|explain|describe|introduce|suggest|recommend",
        r"什么是|怎么用|如何.*使用|为什么.*这样",
    ]

    def __init__(self):
        """初始化规则识别器"""
        # 编译正则表达式
        self.query_pattern = re.compile(
            "|".join(self.QUERY_KEYWORDS), re.IGNORECASE
        )
        self.analyze_pattern = re.compile(
            "|".join(self.ANALYZE_KEYWORDS), re.IGNORECASE
        )
        self.generate_pattern = re.compile(
            "|".join(self.GENERATE_KEYWORDS), re.IGNORECASE
        )
        self.modify_pattern = re.compile(
            "|".join(self.MODIFY_KEYWORDS), re.IGNORECASE
        )
        self.asking_pattern = re.compile(
            "|".join(self.ASKING_KEYWORDS), re.IGNORECASE
        )

    async def detect(
        self,
        message: str,
        context: Optional[dict] = None,
    ) -> IntentResult:
        """
        使用规则匹配识别意图

        Args:
            message: 用户消息
            context: 上下文信息（未使用，保持接口一致性）

        Returns:
            意图识别结果
        """
        message_lower = message.lower()

        # 计算各意图的匹配分数
        scores = {
            IntentType.QUERY: len(self.query_pattern.findall(message)),
            IntentType.ANALYZE: len(self.analyze_pattern.findall(message)),
            IntentType.GENERATE: len(self.generate_pattern.findall(message)),
            IntentType.MODIFY: len(self.modify_pattern.findall(message)),
            IntentType.ASKING: len(self.asking_pattern.findall(message)),
        }

        # 找到得分最高的意图
        max_score = max(scores.values())
        if max_score == 0:
            # 没有匹配到任何关键词，默认为 ASKING
            return IntentResult(
                type=IntentType.ASKING,
                confidence=0.3,
                reason="未匹配到关键词，默认为问答意图",
            )

        # 找到得分最高的意图类型
        intent_type = max(scores.items(), key=lambda x: x[1])[0]

        # 计算置信度（基于匹配次数和消息长度）
        confidence = min(0.9, 0.5 + max_score * 0.1)

        # 生成判断理由
        matched_keywords = []
        if intent_type == IntentType.QUERY:
            matched_keywords = self.query_pattern.findall(message)
        elif intent_type == IntentType.ANALYZE:
            matched_keywords = self.analyze_pattern.findall(message)
        elif intent_type == IntentType.GENERATE:
            matched_keywords = self.generate_pattern.findall(message)
        elif intent_type == IntentType.MODIFY:
            matched_keywords = self.modify_pattern.findall(message)
        elif intent_type == IntentType.ASKING:
            matched_keywords = self.asking_pattern.findall(message)

        reason = f"匹配到关键词: {', '.join(set(matched_keywords[:3]))}"

        # 判断是否需要主动探索
        requires_exploration = intent_type in [
            IntentType.QUERY,
            IntentType.ANALYZE,
            IntentType.GENERATE,
        ]

        return IntentResult(
            type=intent_type,
            confidence=confidence,
            reason=reason,
            requires_exploration=requires_exploration,
        )

