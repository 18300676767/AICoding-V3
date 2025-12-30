"""
AST 查询策略
根据意图类型定义不同的查询策略
"""

from typing import Dict, List, Optional
from enum import Enum

from backend.src.logger import get_logger

logger = get_logger(__name__)


class QueryStrategy(Enum):
    """查询策略类型"""
    BASIC = "basic"  # 基础查询
    MODIFY = "modify"  # 修改操作：关注影响范围
    GENERATE = "generate"  # 生成操作：关注相似模式
    ANALYZE = "analyze"  # 分析操作：关注完整上下文
    QUERY = "query"  # 查询操作：关注基本信息


class ASTQueryStrategy:
    """AST 查询策略"""
    
    @staticmethod
    def get_strategy_for_intent(intent_type: Optional[str]) -> QueryStrategy:
        """
        根据意图类型获取查询策略
        
        Args:
            intent_type: 意图类型（GENERATE, MODIFY, ASKING, QUERY, ANALYZE, OTHER）
            
        Returns:
            查询策略
        """
        if intent_type == "MODIFY":
            return QueryStrategy.MODIFY
        elif intent_type == "GENERATE":
            return QueryStrategy.GENERATE
        elif intent_type in ["ANALYZE", "ASKING"]:
            return QueryStrategy.ANALYZE
        elif intent_type == "QUERY":
            return QueryStrategy.QUERY
        else:
            return QueryStrategy.BASIC
    
    @staticmethod
    def get_query_params(strategy: QueryStrategy) -> Dict[str, bool]:
        """
        获取查询参数配置
        
        Args:
            strategy: 查询策略
            
        Returns:
            查询参数字典
        """
        if strategy == QueryStrategy.MODIFY:
            return {
                "include_callers": True,
                "include_dependencies": True,
                "include_impact": True,
                "include_inheritance": True,
            }
        elif strategy == QueryStrategy.GENERATE:
            return {
                "include_similar": True,
                "include_patterns": True,
                "include_structure": True,
            }
        elif strategy == QueryStrategy.ANALYZE:
            return {
                "include_full_context": True,
            }
        elif strategy == QueryStrategy.QUERY:
            return {
                "include_basic_info": True,
            }
        else:  # BASIC
            return {}
    
    @staticmethod
    def format_context_for_intent(
        context: str, intent_type: Optional[str]
    ) -> str:
        """
        根据意图类型格式化上下文输出
        
        Args:
            context: 原始上下文
            intent_type: 意图类型
            
        Returns:
            格式化后的上下文
        """
        if not context:
            return ""
        
        # 根据意图类型添加提示信息
        if intent_type == "MODIFY":
            return f"{context}\n\n💡 修改建议：请仔细检查依赖关系和影响范围，确保修改不会破坏现有功能。"
        elif intent_type == "GENERATE":
            return f"{context}\n\n💡 生成建议：参考现有代码模式和结构，保持代码风格一致性。"
        elif intent_type in ["ANALYZE", "ASKING", "QUERY"]:
            return f"{context}\n\n💡 分析提示：以上是代码结构信息，可用于理解代码关系和依赖。"
        
        return context

