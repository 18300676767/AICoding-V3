"""
任务复杂度评估器
评估任务是否需要构建任务链
"""

from backend.src.logger import get_logger
from backend.src.modules.intent.detector import IntentResult, IntentType

logger = get_logger(__name__)


class ComplexityAssessor:
    """任务复杂度评估器"""
    
    @staticmethod
    def assess_complexity(
        intent: IntentResult,
        message: str,
        context: dict | None = None,
    ) -> tuple[bool, str]:
        """
        评估任务复杂度
        
        Args:
            intent: 意图识别结果
            message: 用户消息
            context: 上下文信息（可选）
            
        Returns:
            (是否需要任务链, 复杂度说明)
        """
        # 简单任务：直接回答，无需任务链
        simple_intents = [
            IntentType.ASKING,  # 简单询问
            IntentType.QUERY,   # 简单查询（如果AST上下文已包含信息）
        ]
        
        # 复杂任务：需要任务链
        complex_intents = [
            IntentType.GENERATE,  # 代码生成
            IntentType.MODIFY,   # 代码修改
            IntentType.ANALYZE,  # 代码分析（可能需要多个工具）
        ]
        
        # 根据意图类型判断
        if intent.type in complex_intents:
            return True, f"复杂任务：{intent.type.value} 意图需要多步骤执行"
        
        if intent.type in simple_intents:
            # 检查消息复杂度
            message_lower = message.lower()
            
            # 复杂查询关键词（需要多个工具）
            complex_keywords = [
                "分析", "review", "审查", "重构", "优化",
                "实现", "创建", "添加", "修改", "删除",
                "多个", "批量", "所有", "全部",
            ]
            
            # 需要工具调用的关键词（即使简单询问，也需要使用工具）
            tool_required_keywords = [
                "实现", "在", "文件", "代码", "方法", "函数", "类",
                "功能", "结构", "有哪些", "是什么", "如何",
                "查询", "查找", "搜索", "读取", "查看",
            ]
            
            # 如果包含复杂关键词，需要任务链
            if any(keyword in message_lower for keyword in complex_keywords):
                return True, "复杂查询：包含需要多步骤操作的关键词"
            
            # 如果包含需要工具调用的关键词，也需要任务链（确保工具被主动调用）
            if any(keyword in message_lower for keyword in tool_required_keywords):
                return True, "需要工具调用：包含需要查询代码结构或内容的关键词"
            
            # 简单询问，直接回答（不需要工具）
            return False, "简单任务：可以直接回答"
        
        # 默认：根据消息长度和复杂度判断
        if len(message) > 200:
            return True, "复杂任务：消息较长，可能需要多步骤"
        
        return False, "简单任务：可以直接处理"
