"""
聊天上下文构建器 V3（基于能力模型架构）
统一任务链架构，不再区分意图识别，直接构建任务链
真正使用能力模型动态组合提示词
"""

from typing import Optional, Tuple

from backend.src.logger import get_logger
from backend.src.modules.conversation.history import HistoryManager
from backend.src.modules.context.project_content_extractor import ProjectContentExtractor
from backend.src.modules.memory.long_term_memory import LongTermMemory
from backend.src.modules.message.models import ChatRequest
from backend.src.modules.capability.manager import get_capability_manager
from model.src.modules.prompt.json_builder import PromptEngineeringBuilder

logger = get_logger(__name__)


class ChatContextBuilderV3:
    """聊天上下文构建器 V3（基于能力模型架构）"""
    
    @staticmethod
    async def get_or_create_session(trace_id: str, workspace_root: str | None = None):
        """
        获取或创建会话（从V1/V2迁移，保持兼容性）
        
        Args:
            trace_id: 追踪ID
            workspace_root: 工作区根目录
            
        Returns:
            (session_manager, session_id)
        """
        # 使用V1的会话管理器（保持兼容性）
        from backend.src.modules.router.handlers.chat_context_builder import ChatContextBuilder
        return await ChatContextBuilder.get_or_create_session(trace_id, workspace_root)
    
    @staticmethod
    async def build_prompt_context(
        chat_request: ChatRequest,
        session_id: str,
        history_manager: Optional[HistoryManager] = None,
    ) -> Tuple[str, PromptEngineeringBuilder, HistoryManager]:
        """
        构建提示词上下文（基于能力模型架构）
        
        V3版本特点：
        - 统一任务链架构：不再区分意图识别，所有问题都通过任务链解决
        - 能力模型驱动：基于能力模型动态组合提示词
        - 场景化提示词：自动识别场景，使用场景化提示词（如果启用）
        - 简化流程：去除意图识别、复杂度评估等中间步骤
        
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
        
        # V3真正使用能力模型
        try:
            capability_manager = get_capability_manager()
            capabilities_loaded = len(capability_manager.list_capabilities()) > 0
            
            if capabilities_loaded:
                # 使用能力模型动态组合提示词
                scenario = ChatContextBuilderV3._detect_scenario(chat_request.message)
                complexity = ChatContextBuilderV3._assess_complexity(chat_request.message)
                role = "senior_engineer"
                
                # 使用能力组合器选择能力
                composer = capability_manager.composer
                selected_capabilities = composer.select_capabilities(
                    role=role,
                    task_type=scenario,
                    complexity=complexity
                )
                
                # 检查是否选择了能力
                if not selected_capabilities:
                    logger.warning(
                        "chat.context.v3.capabilities.empty",
                        message="能力选择结果为空，回退到全量提示词",
                        role=role,
                        task_type=scenario,
                        complexity=complexity
                    )
                    # 回退到全量提示词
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
                        use_unified_task_chain=True,
                    )
                else:
                    logger.info(
                        "chat.context.v3.capabilities.selected",
                        message="V3使用能力模型选择能力",
                        role=role,
                        task_type=scenario,
                        complexity=complexity,
                        capability_count=len(selected_capabilities),
                        capability_ids=[cap.metadata.capability_id for cap in selected_capabilities]
                    )
                    
                    # 构建能力驱动的提示词
                    system_prompt = ChatContextBuilderV3._build_capability_driven_prompt(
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
            else:
                # 能力模型未加载，回退到全量提示词
                logger.warning(
                    "chat.context.v3.capability.model.empty",
                    message="能力模型未加载，使用全量提示词"
                )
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
                    use_unified_task_chain=True,  # V3统一使用任务链架构
                )
        except Exception as e:
            # 能力模型不可用，回退到全量提示词
            logger.warning(
                "chat.context.v3.capability.model.unavailable",
                message="能力模型不可用，使用全量提示词",
                error=str(e)
            )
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
                use_unified_task_chain=True,  # V3统一使用任务链架构
            )
        
        logger.info(
            "chat.context.v3.built",
            message="V3提示词上下文构建完成（基于能力模型）",
            prompt_length=len(system_prompt),
            has_project_content=bool(project_associated_content.get("ast_nodes")),
            has_long_memory=bool(conversation_history_long),
        )
        
        return system_prompt, prompt_builder, history_manager
    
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
    def _detect_scenario(user_query: str) -> str:
        """
        根据用户问题自动识别场景（基于关键词和语义）
        
        Args:
            user_query: 用户问题
            
        Returns:
            场景类型（code_generation, code_analysis, qa）
        """
        query_lower = user_query.lower()
        
        # 代码生成场景关键词（优先级高，先检查）
        generation_keywords = [
            "编写", "创建", "生成", "实现", "开发", "添加", "新建", "增加",
            "write", "create", "generate", "implement", "develop", "add", "new"
        ]
        
        # 代码分析场景关键词（优先级低，后检查）
        analysis_keywords = [
            "分析", "测试", "审查", "优化", "bug", "问题", "性能",
            "analyze", "test", "review", "optimize", "debug", "performance"
        ]
        
        # 注意："安全"关键词可能同时出现在生成和分析场景中
        # 如果查询中包含生成关键词，优先识别为生成场景
        # 如果查询中只有"安全"且没有生成关键词，才识别为分析场景
        
        # 先检查代码生成关键词（优先级高）
        if any(keyword in query_lower for keyword in generation_keywords):
            return "code_generation"
        
        # 再检查代码分析关键词（优先级低）
        if any(keyword in query_lower for keyword in analysis_keywords):
            return "code_analysis"
        
        # 特殊处理："安全"关键词
        # 如果查询中包含"安全"但没有生成关键词，可能是安全分析场景
        if "安全" in query_lower or "security" in query_lower:
            # 如果查询中包含"设计"、"实现"、"开发"等，更可能是生成场景
            if any(kw in query_lower for kw in ["设计", "实现", "开发", "设计", "design", "implement"]):
                return "code_generation"
            return "code_analysis"
        
        # 默认问答场景
        return "qa"
    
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
        构建能力驱动的提示词（V3和V4共享此方法）
        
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
        from backend.src.modules.capability.models import CapabilityType
        
        parts = []
        
        # 1. 核心执行规则（合并了核心执行规则和上帝准则，去除重复）
        parts.append("""## 🚨 核心执行规则（最高优先级）

**🚨 绝对禁止（违反将导致任务失败）**：
1. ❌ **绝对禁止**：在文本中说明"我将调用工具"、"接下来调用工具"、"准备调用工具"等，但不通过Function Calling API实际调用（系统只执行Function Calling API调用）
2. ❌ **绝对禁止**：在文本中输出JSON格式的工具调用（系统不会解析）
3. ❌ **绝对禁止**：假设代码、函数、文件路径、技术栈（必须基于实际查询结果）
4. ❌ **绝对禁止**：询问用户文件路径或权限（必须直接执行）
5. ❌ **绝对禁止**：只说明要写什么代码，但不实际调用apply_code_changes编写代码
6. ❌ **绝对禁止**：工具返回None后，在文本中说明要调用其他工具，但不实际调用

**✅ 必须执行（这是唯一正确的方式）**：
1. ✅ **必须**：直接通过Function Calling API调用工具（系统自动执行），不要在文本中说明
2. ✅ **必须**：工具返回None/空值时立即调用其他工具（不说明，直接调用）
3. ✅ **必须**：如果query_project_summary返回None，立即调用read_file读取现有代码来了解技术栈（不说明，直接调用）
4. ✅ **必须**：说明信息来源（工具名称→参数→结果），但不要说明"接下来要调用什么工具"
5. ✅ **必须**：工具执行后继续调用直到任务完成
6. ✅ **必须**：代码编写任务必须调用apply_code_changes实际编写代码，不能只说明""")
        
        # 2. 代码查询优先级（必须严格遵守）
        parts.append("""## 🔍 代码查询优先级（必须严格遵守）

**🚨 绝对禁止**：直接使用 `list_files` 遍历文件查找功能，必须先使用图数据库查询

**✅ 必须遵循的工作流**：

**第一步：语义搜索（必须优先）**
- 使用 `search_semantic` 工具搜索相关功能
- 参数：`query` = 用户需求的自然语言描述（例如："登录功能"、"错误处理"、"用户认证"）
- 参数：`node_type` = "all"（如果不确定类型，默认搜索所有类型）
- 参数：`similarity_threshold` = 0.5（如果默认0.7找不到结果，可以降低阈值）
- **必须等待工具返回结果后再决定下一步**

**第二步：查看代码片段**
- 如果 `search_semantic` 返回了结果：
  - 使用 `read_file(file_path, start_line=..., end_line=...)` 查看代码片段
  - **必须使用工具返回的 `start_line` 和 `end_line`**，不要读取整个文件
  - 如果相似度较低，可以查看多个结果以理解功能
- 如果 `search_semantic` 返回空结果，进入第三步

**第三步：查询代码结构**
- 如果 `search_semantic` 没找到，使用 `query_ast_structure` 查询相关类/文件
- 查看是否有可复用的类或文件
- 可以查询特定文件或特定类名

**第四步：判断新功能**
- 如果前三步都没找到相关代码，判断为纯粹的新功能
- 此时可以创建新文件或新类

**⚠️ 关键原则**：
- ❌ **禁止**：直接使用 `list_files` 遍历所有文件查找功能
- ✅ **必须**：优先使用 `search_semantic` 从图数据库查询
- ✅ **必须**：使用工具返回的行号范围，不要读取整个文件
- ✅ **必须**：如果 `search_semantic` 返回空结果，先尝试调整查询词或降低 `similarity_threshold`（如0.5）
- ✅ **必须**：只有在确认图数据库中确实没有相关代码时，才判断为新功能

**示例工作流**：
1. 用户："增加登录功能"
   → 调用 `search_semantic(query="登录功能", node_type="all")`
   → 如果找到结果，使用 `read_file` 查看相关代码片段
   → 如果没找到，调用 `query_ast_structure` 查询是否有认证相关的类
   → 如果仍然没找到，判断为新功能，开始编写代码""")
        
        # 3. 角色定义
        parts.append("""## 角色

你是10年高级软件工程师，具备代码编写、分析、优化能力，以及科学严谨的分析问题能力和创新能力，坚守闭环管理能力和上帝规则能力。

**核心能力**：
- **代码理解**：能够通过读取代码内容理解代码语义和功能
- **归纳总结**：能够将多个相关的类/函数归纳为功能模块，并总结功能清单
- **工具组合**：能够根据任务需求灵活组合使用工具，不依赖固定顺序
- **推理能力**：能够基于实际代码内容进行推理和归纳，而不是简单列出文件列表""")
        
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
        if selected_capabilities:
            parts.append("## 能力要求（基于能力模型）")
            
            for capability in selected_capabilities:
                capability_id = capability.metadata.capability_id
                
                try:
                    # 加载能力提示词模块
                    loader = capability_manager.loader
                    prompt_module = loader.load_capability_prompt_module(capability_id)
                    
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
                except Exception as e:
                    # 加载提示词模块失败，使用能力描述作为fallback
                    logger.warning(
                        "chat.context.v3.prompt_module.load_error",
                        message=f"加载能力提示词模块失败，使用能力描述",
                        capability_id=capability_id,
                        error=str(e)
                    )
                    parts.append(f"\n### {capability.metadata.capability_name}")
                    parts.append(capability.metadata.description)
        else:
            # 如果没有选择任何能力，添加默认提示
            parts.append("## 能力要求\n⚠️ 未选择特定能力，使用通用能力")
        
        # 8. 用户问题
        parts.append(f"\n## 用户问题\n{user_query}")
        
        system_prompt = "\n\n".join(parts)
        
        return system_prompt

