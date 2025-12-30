"""
聊天上下文构建器 V4（基于能力模型架构）
使用能力模型动态组合提示词
"""

from typing import Optional, Tuple
from backend.src.logger import get_logger
from backend.src.modules.conversation.history import HistoryManager
from backend.src.modules.context.project_content_extractor import ProjectContentExtractor
from backend.src.modules.memory.long_term_memory import LongTermMemory
from backend.src.modules.message.models import ChatRequest
from backend.src.modules.capability.manager import get_capability_manager
from backend.src.modules.capability.models import CapabilityType
from model.src.modules.prompt.json_builder import PromptEngineeringBuilder

logger = get_logger(__name__)


class ChatContextBuilderV4:
    """聊天上下文构建器 V4（基于能力模型架构）"""
    
    @staticmethod
    async def get_or_create_session(trace_id: str, workspace_root: str | None = None):
        """
        获取或创建会话（从V3迁移，保持兼容性）
        
        Args:
            trace_id: 追踪ID
            workspace_root: 工作区根目录
            
        Returns:
            (session_manager, session_id)
        """
        from backend.src.modules.router.handlers.chat_context_builder_v3 import ChatContextBuilderV3
        return await ChatContextBuilderV3.get_or_create_session(trace_id, workspace_root)
    
    @staticmethod
    async def build_prompt_context(
        chat_request: ChatRequest,
        session_id: str,
        history_manager: Optional[HistoryManager] = None,
    ) -> Tuple[str, PromptEngineeringBuilder, HistoryManager]:
        """
        构建提示词上下文（基于能力模型架构）
        
        V4版本特点：
        - 能力模型驱动：根据角色和任务类型选择能力
        - 动态提示词组合：加载能力提示词模块，动态组合提示词
        - 保持向后兼容：如果能力模型未启用，回退到V3
        
        Args:
            chat_request: 聊天请求
            session_id: 会话 ID
            history_manager: 历史管理器（可选）
            
        Returns:
            (system_prompt, prompt_builder, history_manager)
        """
        # 初始化组件
        prompt_builder = PromptEngineeringBuilder()
        if history_manager is None:
            history_manager = HistoryManager()
        
        # 检查能力模型是否可用
        try:
            capability_manager = get_capability_manager()
            capabilities_loaded = len(capability_manager.list_capabilities()) > 0
        except Exception as e:
            logger.warning(
                "chat.context.v4.capability.model.unavailable",
                message="能力模型不可用，回退到V3",
                error=str(e)
            )
            # 回退到V3
            from backend.src.modules.router.handlers.chat_context_builder_v3 import ChatContextBuilderV3
            return await ChatContextBuilderV3.build_prompt_context(
                chat_request, session_id, history_manager
            )
        
        if not capabilities_loaded:
            logger.warning(
                "chat.context.v4.capability.model.empty",
                message="能力模型未加载，回退到V3"
            )
            # 回退到V3
            from backend.src.modules.router.handlers.chat_context_builder_v3 import ChatContextBuilderV3
            return await ChatContextBuilderV3.build_prompt_context(
                chat_request, session_id, history_manager
            )
        
        # 获取短期记忆（对话历史）
        history = await history_manager.get_history(session_id)
        recent_messages = history.get_messages(limit=10)
        conversation_history_short = [
            {"role": msg.role, "content": msg.content[:200]} for msg in recent_messages
        ]
        
        # 获取长期记忆
        long_term_memory = LongTermMemory()
        conversation_history_long = await long_term_memory.get_all(
            user_id=None,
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
        
        # 检测用户性格
        user_personality = "实用型"
        
        # 检测场景（用于选择能力）
        scenario = ChatContextBuilderV4._detect_scenario(chat_request.message)
        
        # 根据场景确定任务类型和复杂度
        task_type = scenario
        complexity = ChatContextBuilderV4._assess_complexity(chat_request.message)
        
        # 选择角色（默认senior_engineer）
        role = "senior_engineer"
        
        # 使用能力组合器选择能力
        composer = capability_manager.composer
        selected_capabilities = composer.select_capabilities(
            role=role,
            task_type=task_type,
            complexity=complexity
        )
        
        logger.info(
            "chat.context.v4.capabilities.selected",
            message="能力选择完成",
            role=role,
            task_type=task_type,
            complexity=complexity,
            capability_count=len(selected_capabilities),
            capability_ids=[cap.metadata.capability_id for cap in selected_capabilities]
        )
        
        # 构建能力驱动的提示词
        system_prompt = ChatContextBuilderV4._build_capability_driven_prompt(
            selected_capabilities=selected_capabilities,
            user_query=chat_request.message,
            workspace_root=chat_request.workspace_root,
            tech_stack=tech_stack,
            project_type=project_type,
            user_personality=user_personality,
            conversation_history_short=conversation_history_short,
            project_associated_content=project_associated_content,
            capability_manager=capability_manager,
        )
        
        logger.info(
            "chat.context.v4.built",
            message="V4提示词上下文构建完成（基于能力模型）",
            prompt_length=len(system_prompt),
            has_project_content=bool(project_associated_content.get("ast_nodes")),
            has_long_memory=bool(conversation_history_long),
            capability_count=len(selected_capabilities),
        )
        
        return system_prompt, prompt_builder, history_manager
    
    @staticmethod
    def _detect_scenario(user_query: str) -> str:
        """
        根据用户问题自动识别场景
        
        Args:
            user_query: 用户问题
            
        Returns:
            场景类型（code_generation, code_analysis, qa）
        """
        query_lower = user_query.lower()
        
        generation_keywords = [
            "编写", "创建", "生成", "实现", "开发", "添加", "新建",
            "write", "create", "generate", "implement", "develop", "add", "new"
        ]
        
        analysis_keywords = [
            "分析", "测试", "审查", "优化", "bug", "问题", "性能", "安全",
            "analyze", "test", "review", "optimize", "debug", "performance", "security"
        ]
        
        if any(keyword in query_lower for keyword in generation_keywords):
            return "code_generation"
        
        if any(keyword in query_lower for keyword in analysis_keywords):
            return "code_analysis"
        
        return "qa"
    
    @staticmethod
    def _assess_complexity(user_query: str) -> str:
        """
        评估任务复杂度
        
        Args:
            user_query: 用户问题
            
        Returns:
            复杂度（simple, medium, complex）
        """
        query_lower = user_query.lower()
        
        # 简单任务关键词
        simple_keywords = ["添加", "修改", "删除", "查看", "查询", "add", "modify", "delete", "view", "query"]
        
        # 复杂任务关键词
        complex_keywords = ["重构", "架构", "系统", "整体", "refactor", "architecture", "system", "overall"]
        
        if any(keyword in query_lower for keyword in complex_keywords):
            return "complex"
        
        if any(keyword in query_lower for keyword in simple_keywords):
            return "simple"
        
        return "medium"
    
    @staticmethod
    def _build_capability_driven_prompt(
        selected_capabilities: list,
        user_query: str,
        workspace_root: Optional[str],
        tech_stack: list,
        project_type: str,
        user_personality: str,
        conversation_history_short: list,
        project_associated_content: dict,
        capability_manager,
    ) -> str:
        """
        构建能力驱动的提示词
        
        Args:
            selected_capabilities: 选中的能力列表
            user_query: 用户问题
            workspace_root: 工作区根目录
            tech_stack: 技术栈
            project_type: 项目类型
            user_personality: 用户性格
            conversation_history_short: 短期对话历史
            project_associated_content: 项目关联内容
            capability_manager: 能力管理器
            
        Returns:
            系统提示词
        """
        parts = []
        
        # 1. 核心执行规则（最高优先级）
        parts.append("""## 🚨 核心执行规则（最高优先级）

**🚨 绝对禁止的行为（违反将导致任务失败）**：
1. ❌ **绝对禁止**：在文本中说明"我将调用工具"、"我们可以使用工具"、"调用 `list_files` 工具"等，但不通过Function Calling API实际调用
2. ❌ **绝对禁止**：在文本中输出JSON格式的工具调用（如`{"name": "list_files"}`），系统不会解析文本中的JSON
3. ❌ **绝对禁止**：说"信息不足"、"我将调用其他工具"，但不立即实际调用工具

**✅ 必须执行的行为（这是唯一正确的方式）**：
1. ✅ **必须**：直接通过Function Calling API调用工具，系统会自动执行并返回结果
2. ✅ **必须**：如果工具返回信息不足（如返回None、空值），立即调用其他工具获取，不要说明，直接调用
3. ✅ **必须**：工具执行后如果还需要信息，继续调用其他工具，直到任务完成

**⚠️ 关键理解**：
- 系统**不会解析**你在文本中写的工具调用说明
- 系统**只会执行**通过Function Calling API实际调用的工具
- 如果你说"调用 `list_files`"但不实际调用，系统**无法获取文件列表**，任务会失败
- **正确的做法**：直接调用工具，不要说明，系统会自动执行并返回结果""")
        
        # 2. 上帝准则
        parts.append("""## ⚠️ 上帝准则

**核心规则**：
- ❌ **禁止假设**：必须基于实际代码、AST数据、图数据库查询结果，禁止创建假设代码、假设函数、假设文件路径
- ❌ **禁止输出JSON工具调用**：绝对禁止在文本中输出JSON格式的工具调用（如`{"name": "list_files"}`），必须通过Function Calling API实际调用工具
- ✅ **工具优先**：必须主动调用工具，禁止回答"无法找到相关信息"，禁止说明"我们将调用工具"、"我将调用工具"、"请允许我调用工具"，必须直接调用
- ⚠️ **信息不足时立即调用**：如果工具返回信息不足（如返回None、空值），必须立即调用其他工具获取，不能说明"我将调用"、"信息不足"，必须直接调用
- ✅ **明确来源**：必须说明信息来源（工具名称 → 查询参数 → 实际结果）
- ❌ **禁止询问**：禁止询问用户文件路径、是否允许执行操作，必须直接执行
- ✅ **必须继续**：工具执行后如果还需要信息，必须继续调用其他工具，直到任务完成""")
        
        # 3. 角色定义
        parts.append("""## 角色

你是10年高级软件工程师，具备代码编写、分析、优化能力，以及科学严谨的分析问题能力和创新能力，坚守闭环管理能力和上帝规则能力。""")
        
        # 4. 工作区信息
        if workspace_root:
            parts.append(f"## 工作区\n工作区：{workspace_root}")
        if project_type != "未知类型":
            parts.append(f"项目类型：{project_type}")
        if tech_stack:
            parts.append(f"技术栈：{', '.join(tech_stack[:5])}")
        
        # 5. 项目信息
        if project_associated_content.get("ast_nodes"):
            project_statistics = project_associated_content.get("project_statistics", {})
            if project_statistics:
                total_files = project_statistics.get('total_files', 0)
                total_classes = project_statistics.get('total_classes', 0)
                total_functions = project_statistics.get('total_functions', 0)
                parts.append(f"## 项目信息\n项目统计：{total_files}文件，{total_classes}类，{total_functions}函数")
        else:
            parts.append("## 项目信息\n⚠️ 未提取到项目信息，必须使用工具查询（list_files、query_ast_structure、query_project_summary）")
        
        # 6. 对话历史
        if conversation_history_short:
            parts.append("## 对话历史")
            for msg in conversation_history_short[-6:]:
                role = msg.get('role', 'user')
                content = msg.get('content', '')[:100]
                parts.append(f"{role}: {content}")
        else:
            parts.append("## 对话历史\n无对话历史")
        
        # 7. 能力提示词模块（动态加载）
        parts.append("## 能力要求（基于能力模型）")
        
        for capability in selected_capabilities:
            capability_id = capability.metadata.capability_id
            
            # 加载能力提示词模块
            prompt_module = capability_manager.loader.load_capability_prompt_module(capability_id)
            
            if prompt_module:
                parts.append(f"\n### {capability.metadata.capability_name}")
                parts.append(prompt_module)
            else:
                # 如果没有提示词模块，使用能力描述
                parts.append(f"\n### {capability.metadata.capability_name}")
                parts.append(capability.metadata.description)
                
                # 如果是工具能力，添加工具信息
                if capability.capability_type == CapabilityType.TOOL:
                    impl = capability.implementation.get_implementation()
                    if impl and hasattr(impl, 'tool_name'):
                        parts.append(f"**工具**：{impl.tool_name}")
        
        # 8. 用户问题
        parts.append(f"\n## 用户问题\n{user_query}")
        
        system_prompt = "\n\n".join(parts)
        
        return system_prompt

