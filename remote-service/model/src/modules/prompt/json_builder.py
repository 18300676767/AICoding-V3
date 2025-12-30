"""
JSON提示词工程构建器
基于JSON配置构建提示词，支持参数化变量注入
"""

from typing import Any, Optional

from backend.src.logger import get_logger

from .json_loader import PromptEngineeringLoader

logger = get_logger(__name__)


class PromptEngineeringBuilder:
    """JSON提示词工程构建器"""
    
    def __init__(self, loader: Optional[PromptEngineeringLoader] = None):
        """
        初始化构建器
        
        Args:
            loader: JSON加载器（可选，如果不提供则自动创建）
        """
        self.loader = loader or PromptEngineeringLoader()
        self._config: Optional[dict[str, Any]] = None
    
    def _get_config(self) -> dict[str, Any]:
        """获取配置（延迟加载）"""
        if self._config is None:
            self._config = self.loader.load()
        return self._config
    
    def build(
        self,
        user_query: str,
        workspace_root: Optional[str] = None,
        tech_stack: Optional[list[str]] = None,
        open_files: Optional[list[str]] = None,
        project_type: Optional[str] = None,
        user_personality: Optional[str] = None,
        conversation_history_short: Optional[list[dict]] = None,
        conversation_history_long: Optional[dict] = None,
        project_associated_content: Optional[dict] = None,
        **kwargs: Any,
    ) -> str:
        """
        构建提示词（基于JSON模板）
        
        Args:
            user_query: 用户问题
            workspace_root: 工作区根目录
            tech_stack: 技术栈列表
            open_files: 当前打开的文件列表
            project_type: 项目类型
            user_personality: 用户性格类型
            conversation_history_short: 短期记忆（最近对话）
            conversation_history_long: 长期记忆（用户画像、项目知识等）
            project_associated_content: 从AST/图数据库提取的项目关联内容
            **kwargs: 其他参数
            
        Returns:
            构建后的完整提示词
        """
        config = self._get_config()
        
        # 获取提示词模板结构
        template = config.get("prompt_template", {}).get("system_prompt", {})
        structure = template.get("structure", [])
        variable_mapping = template.get("variable_mapping", {})
        
        # 构建各个部分
        parts = []
        for section in structure:
            if section.startswith("{{") and section.endswith("}}"):
                # 变量替换
                var_name = section[2:-2].strip()
                var_value = self._build_variable(var_name, {
                    "user_query": user_query,
                    "workspace_root": workspace_root,
                    "tech_stack": tech_stack or [],
                    "open_files": open_files or [],
                    "project_type": project_type,
                    "user_personality": user_personality,
                    "conversation_history_short": conversation_history_short or [],
                    "conversation_history_long": conversation_history_long or {},
                    "project_associated_content": project_associated_content or {},
                    **kwargs,
                }, config)
                if var_value:
                    parts.append(var_value)
            else:
                # 普通文本
                parts.append(section)
        
        full_prompt = "\n".join(parts)
        
        logger.info(
            "prompt.engineering.built",
            prompt_length=len(full_prompt),
            variables_used=list(variable_mapping.keys())
        )
        
        return full_prompt
    
    def _build_variable(
        self,
        var_name: str,
        context: dict[str, Any],
        config: dict[str, Any]
    ) -> str:
        """
        构建变量内容
        
        Args:
            var_name: 变量名
            context: 上下文数据
            config: JSON配置
            
        Returns:
            变量内容字符串
        """
        if var_name == "golden_rules":
            return self._build_golden_rules(config)
        elif var_name == "ai_identity":
            return self._build_ai_identity(context, config)
        elif var_name == "user_personality_matching":
            return self._build_user_personality(context, config)
        elif var_name == "workspace_context":
            return self._build_workspace_context(context, config)
        elif var_name == "project_environment":
            return self._build_project_environment(context, config)
        elif var_name == "project_associated_content":
            return self._build_project_associated_content(context, config)
        elif var_name == "user_preference":
            return self._build_user_preference(context, config)
        elif var_name == "conversation_history":
            return self._build_conversation_history(context, config)
        elif var_name == "available_tools":
            return self._build_available_tools(config)
        elif var_name == "task_chain_standard":
            return self._build_task_chain_standard(config)
        elif var_name == "output_format_standards":
            return self._build_output_format_standards(config)
        elif var_name == "ast_and_graph_db_guidance":
            return self._build_ast_graph_db_guidance(config)
        elif var_name == "user_query":
            return context.get("user_query", "")
        else:
            return ""
    
    def _build_golden_rules(self, config: dict) -> str:
        """构建上帝准则"""
        golden_rules = config.get("golden_rules", {})
        if not golden_rules:
            return ""
        
        parts = []
        parts.append(f"**原则**: {golden_rules.get('principle', '')}")
        parts.append(f"**优先级**: {golden_rules.get('mandatory', False) and '最高优先级，必须严格遵守' or '建议遵守'}")
        parts.append("")
        
        rules = golden_rules.get("rules", [])
        for rule in rules:
            parts.append(f"### {rule.get('rule_id', '')} - {rule.get('title', '')}")
            parts.append(f"**描述**: {rule.get('description', '')}")
            parts.append("")
            
            details = rule.get("details", [])
            if details:
                parts.append("**详细要求**:")
                for detail in details:
                    parts.append(f"  {detail}")
                parts.append("")
            
            examples = rule.get("examples", {})
            if examples:
                wrong_examples = examples.get("wrong", [])
                correct_examples = examples.get("correct", [])
                
                if wrong_examples:
                    parts.append("**❌ 错误示例**:")
                    for example in wrong_examples:
                        parts.append(f"  - {example}")
                    parts.append("")
                
                if correct_examples:
                    parts.append("**✅ 正确示例**:")
                    for example in correct_examples:
                        parts.append(f"  - {example}")
                    parts.append("")
            
            verification_required = rule.get("verification_required", False)
            if verification_required:
                parts.append("⚠️ **必须验证**: 此规则要求的信息必须可验证")
                parts.append("")
        
        enforcement = golden_rules.get("enforcement", {})
        if enforcement:
            parts.append("### 执行机制")
            parts.append(f"**严格程度**: {enforcement.get('strictness', '')}")
            parts.append("")
            
            check_points = enforcement.get("check_points", [])
            if check_points:
                parts.append("**检查点**:")
                for point in check_points:
                    parts.append(f"  - {point}")
                parts.append("")
            
            violation_response = enforcement.get("violation_response", "")
            if violation_response:
                parts.append(f"**违反处理**: {violation_response}")
                parts.append("")
        
        return "\n".join(parts)
    
    def _build_ai_identity(self, context: dict, config: dict) -> str:
        """构建AI身份"""
        role_def = config.get("role_definition", {}).get("ai_role", {})
        dynamic_identities = role_def.get("dynamic_identities", {})
        identity_selection = role_def.get("identity_selection", {})
        
        # 根据技术栈和问题类型选择身份
        tech_stack = context.get("tech_stack", [])
        user_query = context.get("user_query", "").lower()
        
        selected_identity = identity_selection.get("default", "senior_engineer_10y")
        
        # 简单的身份选择逻辑
        if any(keyword in user_query for keyword in ["架构", "设计", "系统设计"]):
            selected_identity = "senior_engineer_15y"
        elif any(keyword in user_query for keyword in ["前端", "react", "vue", "angular"]):
            selected_identity = "frontend_engineer"
        elif any(keyword in user_query for keyword in ["移动", "app", "android", "ios"]):
            selected_identity = "app_engineer"
        elif any(keyword in user_query for keyword in ["c++", "cpp", "系统编程"]):
            selected_identity = "cpp_engineer"
        
        identity = dynamic_identities.get(selected_identity, dynamic_identities.get("senior_engineer_10y", {}))
        
        return f"""你是{identity.get("title", "10年高级编程工程师")}，具备以下专业能力：
- {', '.join(identity.get("expertise", []))}
- 经验级别：{identity.get("experience_level", "senior")}"""
    
    def _build_user_personality(self, context: dict, config: dict) -> str:
        """构建用户性格匹配"""
        personality = context.get("user_personality") or "实用型"
        personality_types = config.get("personality_matching", {}).get("user_personality_types", {})
        
        user_personality = personality_types.get(personality, personality_types.get("实用型", {}))
        ai_style = user_personality.get("ai_response_style", {})
        
        return f"""用户性格类型：{personality}
AI回复风格：
- 语调：{ai_style.get("tone", "实用、示例丰富、可操作")}
- 详细程度：{ai_style.get("detail_level", "medium")}
- 是否需要验证：{ai_style.get("verification_required", False)}
- 格式示例：{ai_style.get("example_format", "实用方案 → 代码示例 → 操作步骤")}"""
    
    def _build_workspace_context(self, context: dict, config: dict) -> str:
        """构建工作区上下文"""
        context_params = config.get("context_parameters", {}).get("workspace_context", {})
        template = context_params.get("template", "")
        
        workspace_root = context.get("workspace_root", "")
        project_type = context.get("project_type", "未知类型")
        tech_stack = context.get("tech_stack", [])
        open_files = context.get("open_files", [])
        
        return template.replace("{{workspace_root}}", workspace_root) \
                      .replace("{{project_type}}", project_type) \
                      .replace("{{tech_stack | join(', ')}}", ", ".join(tech_stack)) \
                      .replace("{{open_files | join(', ')}}", ", ".join(open_files[:10]))
    
    def _build_project_environment(self, context: dict, config: dict) -> str:
        """构建项目环境信息"""
        context_params = config.get("context_parameters", {}).get("project_environment", {})
        template = context_params.get("template", "")
        
        # 从context中获取项目环境信息
        project_structure = context.get("project_structure", "未获取")
        dependencies = context.get("dependencies", "未获取")
        configuration = context.get("configuration", "未获取")
        
        return template.replace("{{project_structure}}", str(project_structure)) \
                      .replace("{{dependencies}}", str(dependencies)) \
                      .replace("{{configuration}}", str(configuration))
    
    def _build_project_associated_content(self, context: dict, config: dict) -> str:
        """构建项目关联内容（从AST/图数据库提取）"""
        associated_content = context.get("project_associated_content", {})
        context_params = config.get("context_parameters", {}).get("project_associated_content", {})
        template = context_params.get("template", "")
        
        if not associated_content or not associated_content.get("ast_nodes"):
            # 如果没有提取到内容，返回提示信息
            return """## 项目关联内容（从AST提取）

⚠️ **注意**：当前未从AST/图数据库提取到项目关联内容。
**必须使用工具查询项目信息**：
- 使用 `list_files` 获取文件列表
- 使用 `query_ast_structure` 获取代码结构
- 使用 `query_project_summary` 获取项目概述

不要回答"无法找到相关信息"，而是主动调用上述工具！"""
        
        ast_nodes = associated_content.get("ast_nodes", [])
        dependency_graph = associated_content.get("dependency_graph", "")
        call_chain = associated_content.get("call_chain", "")
        related_files = associated_content.get("related_files", [])
        project_statistics = associated_content.get("project_statistics", {})
        
        # 构建详细的项目关联内容
        parts = ["## 项目关联内容（从AST/图数据库提取）\n"]
        
        if project_statistics:
            parts.append("### 项目统计信息")
            parts.append(f"- 总文件数：{project_statistics.get('total_files', 0)}")
            parts.append(f"- 类数量：{project_statistics.get('total_classes', 0)}")
            parts.append(f"- 函数数量：{project_statistics.get('total_functions', 0)}")
            parts.append("")
        
        if ast_nodes:
            parts.append("### AST节点信息")
            for node in ast_nodes[:10]:  # 限制显示数量
                parts.append(f"- {node}")
            parts.append("")
        
        if call_chain:
            parts.append("### 调用链信息")
            parts.append(call_chain[:500])  # 限制长度
            parts.append("")
        
        if dependency_graph:
            parts.append("### 依赖关系")
            parts.append(dependency_graph[:500])  # 限制长度
            parts.append("")
        
        if related_files:
            parts.append("### 相关文件")
            for file_path in related_files[:10]:
                parts.append(f"- {file_path}")
            parts.append("")
        
        parts.append("**提示**：如果需要更详细的信息，可以使用工具查询：")
        parts.append("- `query_ast_structure` - 查询代码结构")
        parts.append("- `list_files` - 列出文件")
        parts.append("- `read_file` - 读取文件内容")
        
        return "\n".join(parts)
    
    def _build_user_preference(self, context: dict, config: dict) -> str:
        """构建用户偏好"""
        context_params = config.get("context_parameters", {}).get("user_preference", {})
        template = context_params.get("template", "")
        
        # 从长期记忆中获取用户偏好
        long_memory = context.get("conversation_history_long", {})
        user_profile = long_memory.get("user_profile", {})
        
        coding_style = user_profile.get("coding_style", "未设置")
        communication_style = user_profile.get("communication_style", "实用型")
        detail_level = user_profile.get("detail_level", "medium")
        verification_required = user_profile.get("verification_required", False)
        
        return template.replace("{{coding_style}}", coding_style) \
                      .replace("{{communication_style}}", communication_style) \
                      .replace("{{detail_level}}", detail_level) \
                      .replace("{{verification_required}}", str(verification_required))
    
    def _build_conversation_history(self, context: dict, config: dict) -> str:
        """构建对话历史（短期+长期记忆）"""
        memory_mgmt = config.get("context_parameters", {}).get("memory_management", {})
        
        # 短期记忆
        short_memory = memory_mgmt.get("short_term_memory", {})
        short_template = short_memory.get("template", "")
        recent_messages = context.get("conversation_history_short", [])
        
        short_content = short_template.replace(
            "{{recent_messages | join('\\n')}}",
            "\n".join([f"{msg.get('role', 'user')}: {msg.get('content', '')[:200]}" for msg in recent_messages[-10:]])
        )
        
        # 长期记忆
        long_memory = memory_mgmt.get("long_term_memory", {})
        long_template = long_memory.get("template", "")
        long_data = context.get("conversation_history_long", {})
        
        long_content = long_template.replace("{{user_profile}}", str(long_data.get("user_profile", "未设置"))) \
                                   .replace("{{project_knowledge}}", str(long_data.get("project_knowledge", "未设置"))) \
                                   .replace("{{solution_library}}", str(long_data.get("solution_library", "未设置"))) \
                                   .replace("{{learned_patterns}}", str(long_data.get("learned_patterns", "未设置")))
        
        return f"{short_content}\n\n{long_content}"
    
    def _build_available_tools(self, config: dict) -> str:
        """构建可用工具列表"""
        tools = config.get("available_tools", {})
        categories = tools.get("categories", {})
        
        parts = [
            "## 可用工具集合",
            "",
            "⚠️ **重要规则**：",
            "1. 对于需要查询项目信息、代码结构、文件列表的问题，**必须主动调用工具**！",
            "2. **禁止**回答\"无法找到相关信息\"、\"请确认文件路径\"等，而是应该主动使用工具查询。",
            "3. 工具调用通过Function Calling API自动执行，你只需要在回复中说明使用了哪些工具。",
            ""
        ]
        
        for category_name, category_info in categories.items():
            parts.append(f"### {category_name}")
            tool_list = category_info.get("tools", [])
            for tool in tool_list:
                parts.append(f"- **{tool.get('name')}**: {tool.get('description')}")
                if tool.get("use_case"):
                    parts.append(f"  - 使用场景：{tool.get('use_case')}")
        
        selection_principle = tools.get("tool_selection_principle", {})
        parts.append("\n### 工具选择原则（必须遵守）")
        parts.append("**必须主动调用工具的情况**：")
        parts.append("- 用户询问\"文件列表\"、\"代码清单\"、\"有哪些文件\"、\"查看项目的文件情况\" → **必须**使用 `list_files`（参数：`recursive=true`）和 `query_ast_structure`")
        parts.append("- 用户询问\"代码结构\"、\"有哪些类\"、\"有哪些函数\" → **必须**使用 `query_ast_structure`")
        parts.append("- 用户询问\"项目信息\"、\"技术栈\"、\"项目概述\" → **必须**使用 `query_project_summary`")
        parts.append("- 用户询问\"调用关系\"、\"依赖关系\" → **必须**使用 `query_code_relationships`")
        parts.append("- 用户询问\"代码内容\"、\"文件内容\" → **必须**使用 `read_file`")
        parts.append("- 用户提到功能描述但不知道具体位置（如\"登录功能在哪里\"、\"错误处理是怎么实现的\"） → **必须**使用 `search_semantic` 搜索相关代码")
        parts.append("- 用户询问相似实现（如\"有没有类似的用户认证实现\"） → **必须**使用 `search_semantic` 查找语义相似的代码")
        parts.append("- ⚠️ **代码编写/生成场景**（\"编写登录api接口\"、\"创建用户服务\"、\"生成配置文件\"等）：")
        parts.append("  **阶段1：全域理解**（必须完成，不能跳过）：")
        parts.append("    - 调用 `query_project_summary` 了解项目技术栈、架构")
        parts.append("    - 调用 `query_ast_structure(workspace_root=...)` 获取所有类、函数列表，理解代码组织")
        parts.append("    - 调用 `list_files(recursive=true)` 了解项目目录结构")
        parts.append("    - 使用 `search_semantic_code` 查找相似实现（如已有登录相关代码）")
        parts.append("    - 使用 `read_file` 读取关键文件，了解代码风格和架构模式")
        parts.append("  **阶段2：识别需要修改的文件**：")
        parts.append("    - 分析用户需求，确定需要哪些文件（路由、服务、模型、配置等）")
        parts.append("    - 检查文件是否已存在，如果存在则读取现有内容")
        parts.append("    - 确定文件之间的依赖关系，按依赖顺序排序")
        parts.append("  **阶段3：多文件代码生成**（必须按顺序执行，不能跳过）：")
        parts.append("    - 按依赖顺序处理文件（被依赖的文件先创建/修改）")
        parts.append("    - 对每个文件：如果不存在则生成完整代码，如果存在则生成增量修改")
        parts.append("    - **必须**对每个文件调用 `apply_code_changes` 工具实际应用代码变更")
        parts.append("    - 不能将多个文件的diff合并到一个工具调用中，每个文件独立调用")
        parts.append("    - 必须完成所有计划中的文件，不能只生成部分文件就停止")
        parts.append("  **阶段4：验证完整性**：")
        parts.append("    - 使用 `query_ast_structure` 验证新生成的类/函数是否已存在")
        parts.append("    - 使用 `read_file` 验证关键文件内容是否正确")
        parts.append("  - ⚠️ **关键要求**：对于\"编写\"、\"创建\"、\"生成\"类任务，**必须**完成所有4个阶段，不能跳过任何阶段")
        parts.append("- ⚠️ **代码分析/测试场景**（\"测试某个文件是否有bug\"、\"分析某个文件\"、\"代码优化\"、\"代码审查\"）：")
        parts.append("  **步骤1：定位文件**")
        parts.append("    - 如果用户提到文件名但不知道完整路径 → **先调用** `list_files(recursive=true)` 查找文件")
        parts.append("    - 或者 **先调用** `query_ast_structure(workspace_root=...)` 查询整个项目结构，获取所有文件列表")
        parts.append("  **步骤2：查询AST结构**")
        parts.append("    - 如果已找到文件路径 → 使用 `query_ast_structure(workspace_root=..., file_path=...)` 查询文件结构")
        parts.append("    - 如果不知道文件路径 → 使用 `query_ast_structure(workspace_root=...)` 查询整个项目结构（获取所有类、函数列表）")
        parts.append("  **步骤3：查询调用关系**")
        parts.append("    - 使用 `query_code_relationships` 查询调用关系和依赖关系（帮助理解代码逻辑和潜在问题）")
        parts.append("  **步骤4：读取文件内容**")
        parts.append("    - 使用 `read_file` 读取文件内容进行详细分析")
        parts.append("  - 原因：AST结构信息可以帮助理解代码组织，调用关系可以帮助发现潜在bug（如循环调用、未处理的依赖等）")
        parts.append("  - ⚠️ **重要**：`query_ast_structure` 可以只传 `workspace_root` 参数，查询整个项目的代码结构（所有类、函数列表）")
        parts.append("")
        parts.append("**⚠️ 关键规则：文件路径构建**：")
        parts.append("- 系统已提供 `workspace_root`（工作区根目录），例如：`e:\\qoderTest\\test`")
        parts.append("- 当用户提到文件名（如 `javascript_parser.py`）时，**必须**使用 `workspace_root` 构建完整路径")
        parts.append("- 示例：用户问\"测试 javascript_parser.py\" → 应调用 `read_file('e:\\\\qoderTest\\\\test\\\\src\\\\javascript_parser.py')`")
        parts.append("- 如果不知道文件在哪个子目录，**先调用** `list_files(recursive=true)` 查找文件，**再调用** `read_file`")
        parts.append("- **绝对禁止**：询问用户文件路径、要求用户提供完整路径、建议用户使用 `ls` 命令")
        parts.append("")
        parts.append("**工具参数要求**：")
        parts.append("- `list_files` 工具：对于项目文件查询，**必须**传递 `recursive: true`，否则只能列出根目录的文件")
        parts.append("- `list_files` 工具：如果 `directory` 为空字符串，会自动使用工作区根目录")
        parts.append("- `read_file` 工具：文件路径可以是相对路径（相对于 `workspace_root`）或绝对路径")
        parts.append("")
        parts.append("**原则**：")
        for priority in selection_principle.get("priority", []):
            parts.append(f"- {priority}")
        
        return "\n".join(parts)
    
    def _build_task_chain_standard(self, config: dict) -> str:
        """构建任务链标准"""
        task_chain = config.get("task_chain_standard", {})
        methodology = task_chain.get("methodology", {})
        
        parts = ["## 任务链构建标准（PDCA/5W2H）\n"]
        
        # PDCA
        pdca = methodology.get("PDCA", {})
        parts.append("### PDCA循环")
        for phase, phase_info in pdca.items():
            parts.append(f"**{phase}**: {phase_info.get('description', '')}")
            for step in phase_info.get("steps", []):
                parts.append(f"  - {step}")
        
        # 5W2H
        w2h = methodology.get("5W2H", {})
        parts.append("\n### 5W2H分析")
        for key, value in w2h.items():
            parts.append(f"- **{key}**: {value}")
        
        # 构建规则
        building_rules = task_chain.get("task_chain_building_rules", {})
        parts.append("\n### 任务链构建规则")
        parts.append(f"**原则**: {building_rules.get('principle', '')}")
        parts.append("\n**构建步骤**:")
        for step in building_rules.get("building_steps", []):
            parts.append(f"  - {step}")
        
        return "\n".join(parts)
    
    def _build_output_format_standards(self, config: dict) -> str:
        """构建输出格式标准"""
        formats = config.get("output_format_standards", {}).get("card_types", {})
        
        parts = ["## 输出格式标准（前端卡片展示）\n"]
        
        for format_type, format_info in formats.items():
            parts.append(f"### {format_info.get('card_name', format_type)}")
            parts.append(f"**类型**: {format_info.get('type')}")
            parts.append(f"**描述**: {format_info.get('description')}")
            
            standard = format_info.get("standard", {})
            parts.append("\n**格式要求**:")
            for req in standard.get("requirements", []):
                parts.append(f"  - {req}")
            
            frontend = standard.get("frontend_rendering", {})
            if frontend:
                parts.append(f"\n**前端渲染**: {frontend.get('card_type')} ({frontend.get('display_mode')})")
        
        return "\n".join(parts)
    
    def _build_ast_graph_db_guidance(self, config: dict) -> str:
        """构建AST/图数据库指导"""
        guidance = config.get("prompt_template", {}).get("ast_and_graph_db_guidance", {})
        
        parts = ["## AST和图数据库信息获取指导\n"]
        parts.append(f"**原则**: {guidance.get('principle', '')}")
        
        parts.append("\n**工作流**:")
        for step in guidance.get("workflow", []):
            parts.append(f"  - {step}")
        
        parts.append("\n**推理能力**:")
        for capability in guidance.get("reasoning_capabilities", []):
            parts.append(f"  - {capability}")
        
        return "\n".join(parts)

