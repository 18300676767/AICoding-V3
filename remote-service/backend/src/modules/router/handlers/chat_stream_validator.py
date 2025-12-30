"""
流式聊天验证器
负责检测LLM是否在文本中说明了要调用工具但没有实际调用
"""

import re
from typing import List

from backend.src.logger import get_logger

logger = get_logger(__name__)


class StreamValidator:
    """流式响应验证器"""
    
    # 工具关键词
    TOOL_KEYWORDS = [
        "list_files", "query_ast_structure", "query_project_summary",
        "read_file", "apply_code_changes", "search_semantic",
        "query_code_relationships"
    ]
    
    # 说明性关键词（表示LLM在说明要调用工具）
    MENTION_KEYWORDS = [
        "我将", "我会", "接下来", "准备", "我们可以",
        "调用.*获取", "使用.*工具"
    ]
    
    @staticmethod
    def detect_mentioned_but_not_called(
        full_response: str,
        called_tool_names: List[str],
    ) -> List[str]:
        """
        检测LLM是否在文本中说明了要调用工具但没有实际调用
        
        Args:
            full_response: LLM的完整响应文本
            called_tool_names: 已调用的工具名称列表
            
        Returns:
            被提到但未调用的工具列表
        """
        if not full_response.strip():
            return []
        
        mentioned_tools = []
        
        for tool_keyword in StreamValidator.TOOL_KEYWORDS:
            # 检查文本中是否提到了这个工具
            if tool_keyword in full_response.lower():
                # 检查是否使用了说明性关键词
                for mention_keyword in StreamValidator.MENTION_KEYWORDS:
                    # 检查是否在说明要调用这个工具
                    pattern = f"{mention_keyword}.*{tool_keyword}|{tool_keyword}.*{mention_keyword}"
                    if re.search(pattern, full_response, re.IGNORECASE):
                        # 检查是否实际调用了这个工具
                        if tool_keyword not in called_tool_names:
                            mentioned_tools.append(tool_keyword)
                            break
        
        return mentioned_tools
    
    @staticmethod
    def build_force_call_message(mentioned_tools: List[str]) -> dict:
        """
        构建强制调用工具的消息
        
        Args:
            mentioned_tools: 被提到但未调用的工具列表
            
        Returns:
            系统消息字典
        """
        return {
            "role": "system",
            "content": f"⚠️ 检测到你在文本中说明了要调用工具 {', '.join(mentioned_tools)}，但没有实际调用。请立即通过Function Calling API调用这些工具，不要在文本中说明。"
        }

