"""
流式聊天任务链强制器
负责检测和强制代码生成任务完成
"""

from typing import List, Dict, Any

from backend.src.logger import get_logger

logger = get_logger(__name__)


class TaskEnforcer:
    """任务链强制器"""
    
    # 代码生成关键词
    GENERATION_KEYWORDS = [
        "编写", "创建", "生成", "实现", "开发", "添加", "新建", "增加",
        "write", "create", "generate", "implement", "develop", "add", "new"
    ]
    
    # 查询工具列表
    QUERY_TOOLS = [
        "query_project_summary", "list_files", "query_ast_structure",
        "read_file", "search_semantic", "query_code_relationships"
    ]
    
    @staticmethod
    def detect_code_generation_task(user_query: str) -> bool:
        """
        检测是否是代码生成任务
        
        Args:
            user_query: 用户查询
            
        Returns:
            是否是代码生成任务
        """
        if not user_query:
            return False
        
        user_query_lower = user_query.lower()
        return any(keyword in user_query_lower for keyword in TaskEnforcer.GENERATION_KEYWORDS)
    
    @staticmethod
    def check_code_generation_completion(
        all_called_tools_global: List[str],
    ) -> bool:
        """
        检查代码生成任务是否完成（是否调用了apply_code_changes）
        
        Args:
            all_called_tools_global: 全局已调用工具列表
            
        Returns:
            是否已完成（调用了apply_code_changes）
        """
        return "apply_code_changes" in all_called_tools_global
    
    @staticmethod
    def check_only_query_tools(all_called_tools_global: List[str]) -> bool:
        """
        检查是否只调用了查询工具
        
        Args:
            all_called_tools_global: 全局已调用工具列表
            
        Returns:
            是否只调用了查询工具
        """
        if not all_called_tools_global:
            return False
        
        for tool_name in all_called_tools_global:
            if tool_name not in TaskEnforcer.QUERY_TOOLS:
                return False
        
        return True
    
    @staticmethod
    def build_force_continue_message(user_query: str) -> Dict[str, str]:
        """
        构建强制继续消息
        
        Args:
            user_query: 用户查询（用于生成更具体的提示）
            
        Returns:
            系统消息字典
        """
        # 提取任务关键词（用于生成更具体的提示）
        task_keywords = []
        user_query_lower = user_query.lower()
        for keyword in TaskEnforcer.GENERATION_KEYWORDS:
            if keyword in user_query_lower:
                task_keywords.append(keyword)
        
        if task_keywords:
            task_desc = task_keywords[0]
        else:
            task_desc = "代码"
        
        return {
            "role": "system",
            "content": f"⚠️ 检测到这是代码生成任务（编写/创建/生成/实现），但只调用了查询工具，未调用 `apply_code_changes` 编写代码。任务链必须闭环：查询信息 → 分析需求 → 编写代码（apply_code_changes）→ 完成。请立即继续执行：基于查询结果分析需求，然后调用 `apply_code_changes` 编写所有需要的{task_desc}文件，不能只查询就停止。不要在文本中说明步骤，直接执行工具调用。"
        }
    
    @staticmethod
    def build_force_continue_message_recursive(user_query: str) -> Dict[str, str]:
        """
        构建递归强制继续消息（更紧急）
        
        Args:
            user_query: 用户查询
            
        Returns:
            系统消息字典
        """
        return {
            "role": "system",
            "content": "🚨 紧急：这是代码生成任务，必须调用 `apply_code_changes` 编写代码。你已经调用了查询工具，现在必须立即调用 `apply_code_changes` 编写代码。不要继续查询，不要说明步骤，直接调用 `apply_code_changes` 编写登录功能的前后端代码。"
        }
    
    @staticmethod
    def should_force_continue(
        is_code_generation_task: bool,
        called_apply_code_changes: bool,
        only_query_tools: bool,
        current_recursion_depth: int,
        max_recursion_depth: int,
    ) -> bool:
        """
        判断是否应该强制继续执行
        
        Args:
            is_code_generation_task: 是否是代码生成任务
            called_apply_code_changes: 是否调用了apply_code_changes
            only_query_tools: 是否只调用了查询工具
            current_recursion_depth: 当前递归深度
            max_recursion_depth: 最大递归深度
            
        Returns:
            是否应该强制继续
        """
        if not is_code_generation_task:
            return False
        
        if called_apply_code_changes:
            return False
        
        if current_recursion_depth >= max_recursion_depth:
            return False
        
        return only_query_tools

