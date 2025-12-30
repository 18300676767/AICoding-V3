"""
聊天上下文构建器 V2（基于JSON提示词工程）
支持统一任务链架构和参数化变量注入
"""

from typing import Optional, Tuple

from backend.src.logger import get_logger
from backend.src.modules.conversation.history import HistoryManager
from backend.src.modules.context.project_content_extractor import ProjectContentExtractor
from backend.src.modules.memory.long_term_memory import LongTermMemory
from backend.src.modules.message.models import ChatRequest
from backend.src.modules.orchestrator.complexity_assessor import ComplexityAssessor
from backend.src.modules.intent.detector import IntentResult
from model.src.modules.prompt.json_builder import PromptEngineeringBuilder

logger = get_logger(__name__)

# 尝试导入场景化提示词构建器
try:
    from tool.src.modules.prompt.scenario_tools import ScenarioPromptBuilder
    SCENARIO_BUILDER_AVAILABLE = True
except ImportError:
    SCENARIO_BUILDER_AVAILABLE = False
    ScenarioPromptBuilder = None


class ChatContextBuilderV2:
    """聊天上下文构建器 V2（基于JSON提示词工程）"""
    
    @staticmethod
    async def build_prompt_context(
        chat_request: ChatRequest,
        intent_result: IntentResult,
        session_id: str,
        history_manager: Optional[HistoryManager] = None,
        use_unified_task_chain: bool = True,  # 是否使用统一任务链架构
    ) -> Tuple[str, PromptEngineeringBuilder, HistoryManager]:
        """
        构建提示词上下文（基于JSON提示词工程）
        
        Args:
            chat_request: 聊天请求
            intent_result: 意图识别结果（在统一任务链架构中，主要用于兼容）
            session_id: 会话 ID
            history_manager: 历史管理器（可选）
            use_unified_task_chain: 是否使用统一任务链架构（默认True）
            
        Returns:
            (system_prompt, prompt_builder, history_manager)
        """
        # 初始化组件
        prompt_builder = PromptEngineeringBuilder()
        if history_manager is None:
            history_manager = HistoryManager()
        
        # 获取短期记忆（对话历史）
        history = await history_manager.get_history(session_id)
        recent_messages = history.get_messages(limit=10)
        conversation_history_short = [
            {"role": msg.role, "content": msg.content[:200]} for msg in recent_messages
        ]
        
        # 获取长期记忆
        long_term_memory = LongTermMemory()
        conversation_history_long = await long_term_memory.get_all(
            user_id=None,  # TODO: 从session中获取user_id
            workspace_root=chat_request.workspace_root,
        )
        
        # 提取项目关联内容（从AST/图数据库）
        project_content_extractor = ProjectContentExtractor()
        project_associated_content = await project_content_extractor.extract(
            user_query=chat_request.message,
            workspace_root=chat_request.workspace_root or ".",
        )
        
        # 获取项目环境信息
        project_knowledge = conversation_history_long.get("project_knowledge", {})
        project_type = project_knowledge.get("project_type", "未知类型")
        tech_stack = project_knowledge.get("tech_stack", [])
        
        # 检测用户性格（简单实现，基于对话历史）
        user_personality = "实用型"  # TODO: 实现性格检测逻辑
        
        # 检查是否使用场景化提示词
        from backend.src.config import get_config
        config = get_config()
        use_scenario = config.use_scenario_prompts and SCENARIO_BUILDER_AVAILABLE
        
        if use_scenario:
            # 根据意图识别场景
            scenario = ChatContextBuilderV2._detect_scenario(
                intent_result,
                chat_request.message
            )
            
            logger.info(
                "chat.context.v2.scenario.detected",
                message="检测到场景，使用场景化提示词",
                scenario=scenario,
                intent=intent_result.type.value if intent_result else None
            )
            
            # 使用场景化提示词构建器
            scenario_builder = ScenarioPromptBuilder()
            system_prompt = scenario_builder.build_scenario_prompt(
                scenario=scenario,
                user_query=chat_request.message,
                workspace_root=chat_request.workspace_root,
                tech_stack=tech_stack,
                open_files=chat_request.open_files or [],
                project_type=project_type,
                user_personality=user_personality,
                conversation_history_short=conversation_history_short,
                conversation_history_long=conversation_history_long,
                project_associated_content=project_associated_content,
            )
        else:
            # 使用全量提示词（原有方式）
            system_prompt = prompt_builder.build(
                user_query=chat_request.message,
                workspace_root=chat_request.workspace_root,
                tech_stack=tech_stack,
                open_files=chat_request.open_files or [],
                project_type=project_type,
                user_personality=user_personality,
                conversation_history_short=conversation_history_short,
                conversation_history_long=conversation_history_long,
                project_associated_content=project_associated_content,
                use_unified_task_chain=use_unified_task_chain,
            )
        
        logger.info(
            "chat.context.v2.built",
            message="V2提示词上下文构建完成",
            prompt_length=len(system_prompt),
            has_project_content=bool(project_associated_content.get("ast_nodes")),
            has_long_memory=bool(conversation_history_long),
        )
        
        return system_prompt, prompt_builder, history_manager
    
    @staticmethod
    def _detect_scenario(intent_result: IntentResult, user_query: str) -> str:
        """
        根据意图和用户问题检测场景
        
        Args:
            intent_result: 意图识别结果
            user_query: 用户问题
            
        Returns:
            场景类型（code_generation, code_analysis, qa）
        """
        if not intent_result:
            # 如果没有意图识别结果，根据关键词判断
            query_lower = user_query.lower()
            if any(keyword in query_lower for keyword in ["编写", "创建", "生成", "实现", "开发", "添加"]):
                return "code_generation"
            elif any(keyword in query_lower for keyword in ["分析", "测试", "审查", "优化", "bug", "问题"]):
                return "code_analysis"
            else:
                return "qa"
        
        # 根据意图类型判断
        intent_type = intent_result.type.value
        
        if intent_type in ["GENERATE", "MODIFY"]:
            return "code_generation"
        elif intent_type in ["ANALYZE", "QUERY"]:
            # 进一步判断是分析还是问答
            query_lower = user_query.lower()
            if any(keyword in query_lower for keyword in ["分析", "测试", "审查", "优化", "bug", "问题", "性能", "安全"]):
                return "code_analysis"
            else:
                return "qa"
        else:
            return "qa"

