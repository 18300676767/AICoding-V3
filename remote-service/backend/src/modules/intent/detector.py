"""
意图识别器基类和类型定义
"""

from abc import ABC, abstractmethod
from enum import Enum
from typing import Optional

from pydantic import BaseModel


class IntentType(str, Enum):
    """意图类型"""

    QUERY = "QUERY"  # 查询信息
    ANALYZE = "ANALYZE"  # 分析问题
    GENERATE = "GENERATE"  # 生成代码
    MODIFY = "MODIFY"  # 修改代码
    ASKING = "ASKING"  # 纯问答
    OTHER = "OTHER"  # 其他


class IntentResult(BaseModel):
    """意图识别结果"""

    type: IntentType
    confidence: float = 0.0  # 置信度 0.0-1.0
    reason: Optional[str] = None  # 判断理由
    requires_exploration: bool = False  # 是否需要主动探索
    suggested_tools: list[str] = []  # 建议使用的工具
    methodology: Optional[str] = None  # 建议使用的方法论


class IntentDetector(ABC):
    """意图识别器基类"""

    @abstractmethod
    async def detect(
        self,
        message: str,
        context: Optional[dict] = None,
    ) -> IntentResult:
        """
        识别用户消息的意图

        Args:
            message: 用户消息
            context: 上下文信息（工作区、用户画像等）

        Returns:
            意图识别结果
        """
        pass

