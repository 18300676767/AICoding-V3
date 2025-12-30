"""
聊天上下文构建器
提取聊天处理中的公共逻辑，减少代码重复
"""

from typing import Optional, Tuple

from backend.src.logger import get_logger
from backend.src.modules.context.ast_context_builder import ASTContextBuilder
from backend.src.modules.conversation.context import ContextBuilder
from backend.src.modules.conversation.history import HistoryManager
from backend.src.modules.conversation.session import SessionManager
from backend.src.modules.intent.detector import IntentResult
from backend.src.modules.intent.llm_detector import LLMIntentDetector
from backend.src.modules.intent.rule_detector import RuleIntentDetector
from backend.src.modules.message.models import ChatRequest
from model.src.modules.prompt.builder import PromptBuilder
from model.src.modules.prompt.manager import PromptManager

logger = get_logger(__name__)


class ChatContextBuilder:
    """聊天上下文构建器"""
    
    @staticmethod
    async def get_or_create_session(
        session_id: str, workspace_root: Optional[str]
    ) -> Tuple[SessionManager, str]:
        """
        获取或创建会话
        
        Args:
            session_id: 会话 ID
            workspace_root: 工作区根目录
            
        Returns:
            (session_manager, session_id)
        """
        session_manager = SessionManager()
        session = await session_manager.get_session(session_id)
        if not session:
            session = await session_manager.create_session(
                session_id,
                workspace_root=workspace_root,
            )
        return session_manager, session_id
    
    @staticmethod
    async def detect_intent(
        message: str,
        workspace_root: Optional[str],
        conversation_history: Optional[list] = None,
    ) -> IntentResult:
        """
        检测用户意图（支持对话历史感知）
        
        Args:
            message: 用户消息
            workspace_root: 工作区根目录
            conversation_history: 对话历史（最近几轮对话）
            
        Returns:
            意图识别结果
        """
        # 构建上下文，包含对话历史
        context = {"workspace_root": workspace_root}
        
        # 如果有对话历史，分析意图演进
        if conversation_history:
            context["conversation_history"] = conversation_history
            context["previous_intents"] = [
                msg.get("intent") for msg in conversation_history
                if msg.get("intent")
            ]
            
            # 分析是否是复合意图（如"优化"需要先理解再修改）
            context["is_follow_up"] = len(conversation_history) > 0
        
        intent_detector = LLMIntentDetector()
        try:
            intent_result = await intent_detector.detect(
                message,
                context=context,
            )
        except Exception as e:
            logger.warn("intent.llm.failed", message=f"LLM 意图识别失败: {e}")
            rule_detector = RuleIntentDetector()
            intent_result = await rule_detector.detect(message)
        
        # 后处理：检测复合意图
        intent_result = ChatContextBuilder._detect_composite_intent(
            message, intent_result, conversation_history
        )
        
        return intent_result
    
    @staticmethod
    def _detect_composite_intent(
        message: str,
        intent_result: IntentResult,
        conversation_history: Optional[list] = None,
    ) -> IntentResult:
        """
        检测复合意图
        
        复合意图示例：
        - "优化功能" = 先理解（QUERY/ANALYZE） + 后修改（MODIFY）
        - "重构代码" = 先分析（ANALYZE） + 后修改（MODIFY）
        - "添加类似功能" = 先查询（QUERY） + 后生成（GENERATE）
        
        Args:
            message: 用户消息
            intent_result: 当前意图识别结果
            conversation_history: 对话历史
            
        Returns:
            增强后的意图识别结果
        """
        message_lower = message.lower()
        
        # 检测优化/改进类复合意图
        optimization_keywords = ["优化", "改进", "提升", "enhance", "improve", "optimize", "refactor", "重构"]
        if any(keyword in message_lower for keyword in optimization_keywords):
            # 检查对话历史，看是否已经理解过相关代码
            needs_understanding = True
            if conversation_history:
                # 检查最近几轮是否已经查询过相关代码
                recent_messages = conversation_history[-3:] if len(conversation_history) >= 3 else conversation_history
                for msg in recent_messages:
                    prev_intent = msg.get("intent")
                    if prev_intent in ["QUERY", "ANALYZE", "ASKING"]:
                        needs_understanding = False
                        break
            
            if needs_understanding:
                # 标记为复合意图：需要先理解，再修改
                intent_result.requires_exploration = True
                intent_result.suggested_tools = ["query_code", "analyze_structure", "modify_code"]
                logger.info(
                    "intent.composite.detected",
                    message="检测到复合意图：优化功能（需要先理解再修改）",
                    primary_intent=intent_result.type.value,
                )
        
        # 检测生成类复合意图（需要参考现有代码）
        generation_keywords = ["创建类似", "添加类似", "参考", "create similar", "add similar", "based on"]
        if any(keyword in message_lower for keyword in generation_keywords):
            if intent_result.type.value == "GENERATE":
                intent_result.requires_exploration = True
                intent_result.suggested_tools = ["query_code", "find_similar", "generate_code"]
                logger.info(
                    "intent.composite.detected",
                    message="检测到复合意图：生成类似代码（需要先查询参考）",
                    primary_intent=intent_result.type.value,
                )
        
        return intent_result
    
    @staticmethod
    async def build_prompt_context(
        chat_request: ChatRequest,
        intent_result: IntentResult,
        session_id: str,
        history_manager: Optional[HistoryManager] = None,
        needs_task_chain: bool = False,
    ) -> Tuple[str, PromptBuilder, HistoryManager]:
        """
        构建提示词上下文
        
        Args:
            chat_request: 聊天请求
            intent_result: 意图识别结果
            session_id: 会话 ID
            history_manager: 历史管理器（可选，如果不提供则自动创建）
            
        Returns:
            (system_prompt, prompt_builder, history_manager)
        """
        # 初始化组件
        prompt_manager = PromptManager()
        prompt_builder = PromptBuilder(prompt_manager)
        if history_manager is None:
            history_manager = HistoryManager()
        
        # 构建工作区上下文
        workspace_context = None
        ast_context = None
        project_summary = None
        
        if chat_request.workspace_root:
            # 尝试获取项目概述（如果存在）
            try:
                from storage.graph.src.modules.project_storage import ProjectStorage
                from backend.src.modules.project.summarizer import ProjectSummarizer
                
                project_storage = ProjectStorage()
                project_info = await project_storage.get_project_by_workspace(chat_request.workspace_root)
                
                if project_info:
                    project_id = project_info.get("project_id")
                    logger.info(
                        "chat.project_info.found",
                        message="找到项目信息",
                        project_id=project_id,
                        workspace_root=chat_request.workspace_root
                    )
                    
                    # 获取项目概要
                    summarizer = ProjectSummarizer()
                    try:
                        # 获取项目概要（如果生成失败，使用项目基本信息）
                        project_summary = await summarizer.get_summary(project_id)
                        if not project_summary:
                            # 如果没有概要，使用项目基本信息
                            logger.debug(
                                "chat.project_summary.using_basic_info",
                                message="使用项目基本信息（概要生成失败）",
                                project_id=project_id
                            )
                            project_summary = {
                                "overview": f"这是一个 {project_info.get('project_type', '未知类型')} 项目",
                                "tech_stack": project_info.get("tech_stack", []),
                                "dependencies": project_info.get("dependencies", []),
                                "statistics": project_info.get("statistics", {}),
                            }
                        else:
                            # 格式化概要以便在提示词中使用
                            if isinstance(project_summary, dict):
                                llm_summary = project_summary.get("llm_summary", {})
                                if llm_summary:
                                    formatted_summary = {
                                        "overview": llm_summary.get("overview", ""),
                                        "architecture": llm_summary.get("architecture", {}),
                                        "tech_selection": llm_summary.get("tech_selection", {}),
                                        "key_dependencies": llm_summary.get("key_dependencies", {}),
                                    }
                                    logger.info(
                                        "chat.project_summary.formatted",
                                        message="项目概要已格式化",
                                        project_id=project_id,
                                        has_overview=bool(formatted_summary.get("overview")),
                                        has_architecture=bool(formatted_summary.get("architecture")),
                                        has_tech_selection=bool(formatted_summary.get("tech_selection")),
                                        overview_preview=formatted_summary.get("overview", "")[:100]
                                    )
                                    project_summary = formatted_summary
                    except Exception as e:
                        logger.warning(
                            "chat.project_summary.get_failed",
                            message="获取项目概要失败，使用项目基本信息",
                            project_id=project_id,
                            error=str(e)
                        )
                        # 使用项目基本信息
                        project_summary = {
                            "overview": f"这是一个 {project_info.get('project_type', '未知类型')} 项目",
                            "tech_stack": project_info.get("tech_stack", []),
                            "dependencies": project_info.get("dependencies", []),
                            "statistics": project_info.get("statistics", {}),
                        }
                    
                    if project_summary:
                        # 详细记录项目概述内容
                        overview = project_summary.get("overview", "")
                        has_architecture = bool(project_summary.get("architecture"))
                        has_tech_selection = bool(project_summary.get("tech_selection"))
                        tech_stack = project_summary.get("tech_stack", [])
                        
                        logger.info(
                            "chat.project_summary.loaded",
                            message="项目概要已加载",
                            project_id=project_id,
                            workspace_root=chat_request.workspace_root,
                            has_overview=bool(overview),
                            overview_preview=overview[:150] if overview else "",
                            has_architecture=has_architecture,
                            has_tech_selection=has_tech_selection,
                            tech_stack_count=len(tech_stack),
                            tech_stack_preview=tech_stack[:5] if tech_stack else []
                        )
                    else:
                        logger.debug(
                            "chat.project_summary.not_found",
                            message="项目概要不存在，将使用项目基本信息",
                            project_id=project_id
                        )
                        # 如果没有概要，使用项目基本信息
                        project_summary = {
                            "overview": f"这是一个 {project_info.get('project_type', '未知类型')} 项目",
                            "tech_stack": project_info.get("tech_stack", []),
                            "dependencies": project_info.get("dependencies", []),
                            "statistics": project_info.get("statistics", {}),
                        }
                else:
                    logger.info(
                        "chat.project_info.not_found",
                        message="未找到项目信息，将使用工作区基本信息",
                        workspace_root=chat_request.workspace_root
                    )
                    # 即使没有项目信息，也创建一个基本的工作区信息
                    project_summary = {
                        "overview": f"工作区位于 {chat_request.workspace_root}，项目信息正在加载中或尚未上传。",
                        "workspace_root": chat_request.workspace_root,
                    }
            except Exception as e:
                logger.warning(
                    "chat.project_summary.error",
                    message="获取项目概述失败（不影响主流程）",
                    error=str(e),
                    exc_info=True
                )
                project_summary = None
            # 构建 AST 上下文（从图数据库查询代码结构）
            try:
                ast_context_builder = ASTContextBuilder()
                
                # 如果是复合意图（如优化），需要结合对话历史中的实体信息
                # 例如：第一轮问了"UserService"，第二轮说"优化它"，需要知道"它"指的是 UserService
                effective_intent = intent_result.type.value if intent_result else None
                effective_query = chat_request.message
                
                # 获取对话历史，提取之前提到的代码实体
                history = await history_manager.get_history(session_id)
                if history and history.messages:
                    # 从最近几轮对话中提取代码实体
                    recent_messages = history.messages[-4:]  # 最近2轮对话（每轮2条消息）
                    previous_entities = EntityExtractor.extract_entities_from_history(
                        [msg.content for msg in recent_messages if msg.role == "user"]
                    )
                    
                    # 如果当前消息中没有实体，但历史中有，使用历史实体
                    current_entities = EntityExtractor.extract_entities(chat_request.message)
                    if not current_entities and previous_entities:
                        logger.info(
                            "ast.context.using_history",
                            message="当前消息未提取到实体，使用对话历史中的实体",
                            previous_entities=previous_entities,
                        )
                        # 将历史实体添加到查询中（用于上下文构建）
                        effective_query = f"{chat_request.message} ({', '.join([e[1] for e in previous_entities[:3]])})"
                
                ast_context = await ast_context_builder.build_context(
                    workspace_root=chat_request.workspace_root,
                    user_query=effective_query,
                    intent_type=effective_intent,
                    open_files=chat_request.open_files,
                )
            except Exception as e:
                logger.warning(
                    "chat.ast_context.error",
                    message="构建 AST 上下文失败（不影响主流程）",
                    error=str(e)
                )
                ast_context = None
            
            file_contexts = None
            if chat_request.files:
                file_contexts = [
                    {"path": f.path, "content": f.content}
                    for f in chat_request.files
                ]
            workspace_context = prompt_builder.build_workspace_context(
                workspace_root=chat_request.workspace_root,
                open_files=chat_request.open_files,
                file_contexts=file_contexts,
                ast_context=ast_context,
                project_summary=project_summary,
            )
            
            # 记录 AST 上下文状态
            if ast_context:
                logger.info(
                    "chat.ast_context.provided",
                    message="AST 上下文已提供",
                    ast_context_length=len(ast_context),
                    ast_context_preview=ast_context[:200]  # 前200个字符
                )
            else:
                logger.debug(
                    "chat.ast_context.empty",
                    message="AST 上下文为空",
                    workspace_root=chat_request.workspace_root,
                    user_query=chat_request.message[:100]
                )
        
        # 获取对话历史上下文（用于提示词）
        conversation_context_text = await ContextBuilder(history_manager).build_context_text(
            session_id,
            workspace_context=workspace_context,
            intent_constraint=None,  # 现在由 PromptBuilder 内部处理
            max_history=5,
        )
        
        # 构建完整提示词（使用模块化系统）
        system_prompt = prompt_builder.build(
            prompt_id="default",
            intent_type=intent_result.type.value,  # 传递意图类型，自动加载对应模块
            workspace_context=workspace_context,
            conversation_context=conversation_context_text,
            needs_todos=needs_task_chain,  # 如果需要任务链，加载Todo格式模块
            complex_task=needs_task_chain,  # 标记为复杂任务
            # TODO: 用户画像和方法论上下文（待实现）
            # user_profile=user_profile,
        )
        
        return system_prompt, prompt_builder, history_manager

