"""
意图识别模块测试
"""

import pytest

from backend.src.modules.intent.detector import IntentResult, IntentType
from backend.src.modules.intent.rule_detector import RuleIntentDetector


@pytest.mark.asyncio
async def test_rule_detector_query():
    """测试规则识别器 - 查询意图"""
    detector = RuleIntentDetector()
    result = await detector.detect("查询项目中有哪些文件")
    assert result.type == IntentType.QUERY
    assert result.confidence > 0.5


@pytest.mark.asyncio
async def test_rule_detector_generate():
    """测试规则识别器 - 生成意图"""
    detector = RuleIntentDetector()
    result = await detector.detect("创建一个新的 Python 文件")
    assert result.type == IntentType.GENERATE
    assert result.confidence > 0.5


@pytest.mark.asyncio
async def test_rule_detector_modify():
    """测试规则识别器 - 修改意图"""
    detector = RuleIntentDetector()
    result = await detector.detect("修改 app.py 文件")
    assert result.type == IntentType.MODIFY
    assert result.confidence > 0.5


@pytest.mark.asyncio
async def test_rule_detector_analyze():
    """测试规则识别器 - 分析意图"""
    detector = RuleIntentDetector()
    result = await detector.detect("分析代码性能问题")
    assert result.type == IntentType.ANALYZE
    assert result.confidence > 0.5


@pytest.mark.asyncio
async def test_rule_detector_asking():
    """测试规则识别器 - 问答意图"""
    detector = RuleIntentDetector()
    result = await detector.detect("解释一下这个函数的作用")
    assert result.type == IntentType.ASKING
    assert result.confidence > 0.5


@pytest.mark.asyncio
async def test_rule_detector_default():
    """测试规则识别器 - 默认情况"""
    detector = RuleIntentDetector()
    result = await detector.detect("你好")
    # 没有匹配到关键词，应该返回 ASKING
    assert result.type == IntentType.ASKING
    assert result.confidence < 0.5


def test_intent_result_model():
    """测试意图结果模型"""
    result = IntentResult(
        type=IntentType.QUERY,
        confidence=0.8,
        reason="匹配到查询关键词",
        requires_exploration=True,
    )
    assert result.type == IntentType.QUERY
    assert result.confidence == 0.8
    assert result.requires_exploration is True

