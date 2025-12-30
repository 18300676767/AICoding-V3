"""
场景化提示词工具
将长提示词拆分为场景化工具，降低单次LLM调用的提示词长度
"""

from typing import Any, Optional

from typing import Any, Optional

from backend.src.logger import get_logger

try:
    from model.src.modules.prompt.json_builder import PromptEngineeringBuilder
    from model.src.modules.prompt.json_loader import PromptEngineeringLoader
except ImportError:
    # 如果导入失败，使用占位符
    PromptEngineeringBuilder = None
    PromptEngineeringLoader = None

logger = get_logger(__name__)


# 场景化工具定义
SCENARIO_TOOLS = [
    {
        "name": "code_generation_tool",
        "description": "代码编写/生成工具：用于编写代码、创建服务、生成配置文件等场景。遵循10年高级软件工程师的9步法工作流程（需求分析 → 数据建模 → 影响分析 → 方案制定 → 依赖检查 → 代码实现 → 代码审查 → 优化修复 → 总结建议）。",
        "parameters": {
            "type": "object",
            "properties": {
                "user_query": {
                    "type": "string",
                    "description": "用户需求描述（例如：'编写登录API接口'、'创建用户服务'、'生成配置文件'）"
                },
                "workspace_root": {
                    "type": "string",
                    "description": "工作区根目录路径"
                },
                "context": {
                    "type": "object",
                    "description": "上下文信息（项目信息、已提取的AST数据等）",
                    "properties": {
                        "tech_stack": {"type": "array", "items": {"type": "string"}},
                        "project_type": {"type": "string"},
                        "open_files": {"type": "array", "items": {"type": "string"}},
                        "project_associated_content": {"type": "object"},
                        "conversation_history": {"type": "array"},
                    }
                }
            },
            "required": ["user_query", "workspace_root"]
        },
        "scenario": "code_generation",
        "handler": None,  # 将在下面定义
    },
    {
        "name": "code_analysis_tool",
        "description": "代码分析/测试工具：用于代码审查、bug测试、代码优化等场景。遵循代码分析工作流程（定位文件 → 查询AST结构 → 查询调用关系 → 读取文件内容 → 综合分析）。",
        "parameters": {
            "type": "object",
            "properties": {
                "user_query": {
                    "type": "string",
                    "description": "分析需求描述（例如：'测试javascript_parser.py是否有bug'、'分析订单服务的性能问题'、'审查用户认证模块的安全性'）"
                },
                "workspace_root": {
                    "type": "string",
                    "description": "工作区根目录路径"
                },
                "target_file": {
                    "type": "string",
                    "description": "目标文件路径（可选，如果不提供则从user_query中提取）"
                },
                "context": {
                    "type": "object",
                    "description": "上下文信息",
                    "properties": {
                        "tech_stack": {"type": "array", "items": {"type": "string"}},
                        "project_type": {"type": "string"},
                        "project_associated_content": {"type": "object"},
                        "conversation_history": {"type": "array"},
                    }
                }
            },
            "required": ["user_query", "workspace_root"]
        },
        "scenario": "code_analysis",
        "handler": None,  # 将在下面定义
    },
    {
        "name": "qa_tool",
        "description": "问答工具：用于回答项目相关问题、代码清单查询、技术栈查询等简单问答场景。",
        "parameters": {
            "type": "object",
            "properties": {
                "user_query": {
                    "type": "string",
                    "description": "用户问题（例如：'介绍下本项目的代码清单'、'项目使用了哪些技术栈'、'有哪些API接口'）"
                },
                "workspace_root": {
                    "type": "string",
                    "description": "工作区根目录路径"
                },
                "context": {
                    "type": "object",
                    "description": "上下文信息",
                    "properties": {
                        "tech_stack": {"type": "array", "items": {"type": "string"}},
                        "project_type": {"type": "string"},
                        "project_associated_content": {"type": "object"},
                        "conversation_history": {"type": "array"},
                    }
                }
            },
            "required": ["user_query", "workspace_root"]
        },
        "scenario": "qa",
        "handler": None,  # 将在下面定义
    },
]


class ScenarioPromptBuilder:
    """场景化提示词构建器"""
    
    def __init__(self):
        self.loader = PromptEngineeringLoader()
        self._config: Optional[dict[str, Any]] = None
    
    def _get_config(self) -> dict[str, Any]:
        """获取配置（延迟加载）"""
        if self._config is None:
            self._config = self.loader.load()
        return self._config
    
    def build_scenario_prompt(
        self,
        scenario: str,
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
        构建场景化提示词（只包含该场景需要的内容）
        
        Args:
            scenario: 场景类型（code_generation, code_analysis, qa）
            user_query: 用户问题
            workspace_root: 工作区根目录
            tech_stack: 技术栈
            open_files: 打开的文件列表
            project_type: 项目类型
            user_personality: 用户性格
            conversation_history_short: 短期记忆
            conversation_history_long: 长期记忆
            project_associated_content: 项目关联内容
            **kwargs: 其他参数
            
        Returns:
            场景化提示词（精简版）
        """
        config = self._get_config()
        
        # 根据场景选择需要包含的部分
        scenario_structure = self._get_scenario_structure(scenario, config)
        
        # 构建提示词
        parts = []
        for section in scenario_structure:
            if section.startswith("{{") and section.endswith("}}"):
                var_name = section[2:-2].strip()
                var_value = self._build_scenario_variable(
                    var_name,
                    scenario,
                    {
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
                    },
                    config
                )
                if var_value:
                    parts.append(var_value)
            else:
                parts.append(section)
        
        full_prompt = "\n".join(parts)
        
        logger.info(
            "scenario.prompt.built",
            scenario=scenario,
            prompt_length=len(full_prompt),
            variables_count=len([s for s in scenario_structure if s.startswith("{{")])
        )
        
        return full_prompt
    
    def _get_scenario_structure(self, scenario: str, config: dict) -> list[str]:
        """
        根据场景获取提示词结构（只包含该场景需要的部分）
        
        Args:
            scenario: 场景类型
            config: JSON配置
            
        Returns:
            场景化提示词结构列表
        """
        # 基础结构（所有场景都需要，精简版）
        base_structure = [
            "## 🚨 核心执行规则（最高优先级）",
            "{{execution_rules_critical}}",
            "",
            "## ⚠️ 上帝准则",
            "{{golden_rules_compact}}",
            "",
            "## 角色",
            "{{ai_identity}}",
            "",
            "## 工作区",
            "{{workspace_context}}",
            "",
            "## 项目信息",
            "{{project_associated_content}}",
            "",
            "## 对话历史",
            "{{conversation_history}}",
            "",
        ]
        
        # 根据场景添加特定内容
        if scenario == "code_generation":
            return base_structure + [
                "## 核心原则（代码编写场景）",
                "{{core_principles_code_generation}}",
                "",
                "## 可用工具集合（代码编写相关）",
                "{{available_tools_code_generation}}",
                "",
                "## 工具使用示例（代码编写场景）",
                "{{tool_examples_code_generation}}",
                "",
                "## 代码生成工作流程（9步法）",
                "{{code_generation_workflow}}",
                "",
                "## 用户问题",
                "{{user_query}}"
            ]
        elif scenario == "code_analysis":
            return base_structure + [
                "## 核心原则（代码分析场景）",
                "{{core_principles_code_analysis}}",
                "",
                "## 可用工具集合（代码分析相关）",
                "{{available_tools_code_analysis}}",
                "",
                "## 工具优先级和选择逻辑（代码分析场景）",
                "{{tool_priority_code_analysis}}",
                "",
                "## 工具使用示例（代码分析场景）",
                "{{tool_examples_code_analysis}}",
                "",
                "## 代码分析工作流程",
                "{{code_analysis_workflow}}",
                "",
                "## 用户问题",
                "{{user_query}}"
            ]
        elif scenario == "qa":
            return base_structure + [
                "## 核心原则（问答场景）",
                "{{core_principles_qa}}",
                "",
                "## 可用工具集合（问答相关）",
                "{{available_tools_qa}}",
                "",
                "## 用户问题",
                "{{user_query}}"
            ]
        else:
            # 默认返回完整结构
            template = config.get("prompt_template", {}).get("system_prompt", {})
            return template.get("structure", [])
    
    def _build_scenario_variable(
        self,
        var_name: str,
        scenario: str,
        context: dict[str, Any],
        config: dict[str, Any]
    ) -> str:
        """
        构建场景化变量内容（只包含该场景需要的内容）
        
        Args:
            var_name: 变量名
            scenario: 场景类型
            context: 上下文
            config: JSON配置
            
        Returns:
            变量内容字符串
        """
        # 使用原有的构建器构建基础变量
        if PromptEngineeringBuilder is None or PromptEngineeringLoader is None:
            # 如果无法导入，返回简化版本
            if var_name == "user_query":
                return context.get("user_query", "")
            return ""
        
        builder = PromptEngineeringBuilder(self.loader)
        
        # 基础变量（所有场景都需要）
        if var_name == "execution_rules_critical":
            return self._build_execution_rules_critical(config)
        elif var_name == "golden_rules_compact":
            return self._build_golden_rules_compact(config)
        elif var_name == "ai_identity":
            return self._build_ai_identity_compact(context, config)
        elif var_name == "workspace_context":
            return self._build_workspace_context_compact(context, config)
        elif var_name == "project_associated_content":
            return self._build_project_associated_content_compact(context, config)
        elif var_name == "conversation_history":
            return self._build_conversation_history_compact(context, config)
        elif var_name == "user_query":
            return context.get("user_query", "")
        elif var_name in ["golden_rules", "user_personality_matching", "project_environment", "user_preference"]:
            # 这些变量在精简版中不需要，返回空字符串
            return ""
        
        # 场景特定变量
        if var_name == "core_principles_code_generation":
            return self._build_code_generation_principles(config)
        elif var_name == "available_tools_code_generation":
            return self._build_code_generation_tools(config)
        elif var_name == "tool_examples_code_generation":
            return self._build_code_generation_tool_examples(config)
        elif var_name == "code_generation_workflow":
            return self._build_code_generation_workflow(config)
        elif var_name == "core_principles_code_analysis":
            return self._build_code_analysis_principles(config)
        elif var_name == "available_tools_code_analysis":
            return self._build_code_analysis_tools(config)
        elif var_name == "code_analysis_workflow":
            return self._build_code_analysis_workflow(config)
        elif var_name == "core_principles_qa":
            return self._build_qa_principles(config)
        elif var_name == "available_tools_qa":
            return self._build_qa_tools(config)
        elif var_name == "output_format_standards":
            if PromptEngineeringBuilder is not None:
                return builder._build_output_format_standards(config)
            return ""
        else:
            return ""
    
    def _build_execution_rules_critical(self, config: dict) -> str:
        """构建核心执行规则（最高优先级，放在最前面）"""
        return """**🚨 绝对禁止的行为（违反将导致任务失败）**：
1. ❌ **绝对禁止**：在文本中说明"我将调用工具"、"我们可以使用工具"、"调用 `list_files` 工具"等，但不通过Function Calling API实际调用
2. ❌ **绝对禁止**：在文本中输出JSON格式的工具调用（如`{\"name\": \"list_files\"}`），系统不会解析文本中的JSON
3. ❌ **绝对禁止**：说"信息不足"、"我将调用其他工具"，但不立即实际调用工具

**✅ 必须执行的行为（这是唯一正确的方式）**：
1. ✅ **必须**：直接通过Function Calling API调用工具，系统会自动执行并返回结果
2. ✅ **必须**：如果工具返回信息不足（如返回None、空值），立即调用其他工具获取，不要说明，直接调用
3. ✅ **必须**：工具执行后如果还需要信息，继续调用其他工具，直到任务完成

**⚠️ 关键理解**：
- 系统**不会解析**你在文本中写的工具调用说明
- 系统**只会执行**通过Function Calling API实际调用的工具
- 如果你说"调用 `list_files`"但不实际调用，系统**无法获取文件列表**，任务会失败
- **正确的做法**：直接调用工具，不要说明，系统会自动执行并返回结果"""
    
    def _build_golden_rules_compact(self, config: dict) -> str:
        """构建精简版上帝准则（只保留核心规则）"""
        return """**核心规则**：
- ❌ **禁止假设**：必须基于实际代码、AST数据、图数据库查询结果，禁止创建假设代码、假设函数、假设文件路径
- ❌ **禁止输出JSON工具调用**：绝对禁止在文本中输出JSON格式的工具调用（如`{\"name\": \"list_files\"}`），必须通过Function Calling API实际调用工具
- ✅ **工具优先**：必须主动调用工具，禁止回答"无法找到相关信息"，禁止说明"我们将调用工具"、"我将调用工具"、"请允许我调用工具"，必须直接调用
- ⚠️ **信息不足时立即调用**：如果工具返回信息不足（如返回None、空值），必须立即调用其他工具获取，不能说明"我将调用"、"信息不足"，必须直接调用
- ✅ **明确来源**：必须说明信息来源（工具名称 → 查询参数 → 实际结果）
- ❌ **禁止询问**：禁止询问用户文件路径、是否允许执行操作，必须直接执行
- ✅ **必须继续**：工具执行后如果还需要信息，必须继续调用其他工具，直到任务完成"""
    
    def _build_ai_identity_compact(self, context: dict, config: dict) -> str:
        """构建精简版AI身份"""
        if PromptEngineeringBuilder is None:
            return "你是10年高级软件工程师，具备代码编写、分析、优化能力，以及科学严谨的分析问题能力和创新能力，坚守闭环管理能力和上帝规则能力。"
        
        builder = PromptEngineeringBuilder(self.loader)
        full_identity = builder._build_ai_identity(context, config)
        # 只保留第一行（身份描述）
        lines = full_identity.split("\n")
        return lines[0] if lines else "你是10年高级软件工程师"
    
    def _build_workspace_context_compact(self, context: dict, config: dict) -> str:
        """构建精简版工作区上下文"""
        workspace_root = context.get("workspace_root", "")
        project_type = context.get("project_type", "未知类型")
        tech_stack = context.get("tech_stack", [])
        
        parts = []
        if workspace_root:
            parts.append(f"工作区：{workspace_root}")
        if project_type != "未知类型":
            parts.append(f"项目类型：{project_type}")
        if tech_stack:
            parts.append(f"技术栈：{', '.join(tech_stack[:5])}")  # 只显示前5个
        
        return "\n".join(parts) if parts else "工作区信息未获取"
    
    def _build_project_associated_content_compact(self, context: dict, config: dict) -> str:
        """构建精简版项目关联内容"""
        associated_content = context.get("project_associated_content", {})
        
        if not associated_content or not associated_content.get("ast_nodes"):
            return "⚠️ 未提取到项目信息，必须使用工具查询（list_files、query_ast_structure、query_project_summary）"
        
        project_statistics = associated_content.get("project_statistics", {})
        parts = []
        
        if project_statistics:
            total_files = project_statistics.get('total_files', 0)
            total_classes = project_statistics.get('total_classes', 0)
            total_functions = project_statistics.get('total_functions', 0)
            if total_files > 0:
                parts.append(f"项目统计：{total_files}文件，{total_classes}类，{total_functions}函数")
        
        ast_nodes = associated_content.get("ast_nodes", [])
        if ast_nodes:
            # 只显示前3个节点
            parts.append("相关节点：" + ", ".join([str(node)[:50] for node in ast_nodes[:3]]))
        
        return "\n".join(parts) if parts else "项目信息已提取（使用工具获取详细信息）"
    
    def _build_conversation_history_compact(self, context: dict, config: dict) -> str:
        """构建精简版对话历史"""
        recent_messages = context.get("conversation_history_short", [])
        
        if not recent_messages:
            return "无对话历史"
        
        # 只显示最近3轮对话（6条消息）
        recent = recent_messages[-6:]
        parts = []
        for msg in recent:
            role = msg.get('role', 'user')
            content = msg.get('content', '')[:100]  # 限制长度
            parts.append(f"{role}: {content}")
        
        return "\n".join(parts)
    
    def _build_code_generation_principles(self, config: dict) -> str:
        """构建代码生成场景的核心原则（精简版）"""
        return """## 核心原则（代码编写场景）

**工作流程（9步法，指导性）**：需求分析 → 数据建模 → 影响分析 → 方案制定 → 依赖检查 → 代码实现 → 代码审查 → 优化修复 → 总结建议

**使用原则**：
- 9步法是**指导性框架**，根据任务复杂度和实际情况**灵活选择**需要的步骤
- 简单任务可以跳过某些步骤（如数据建模、影响分析），直接进入实现
- 复杂任务应该完整执行所有相关步骤，确保严谨性
- **必须实际执行代码编写**（使用 `apply_code_changes`），不能只说明要写什么
- 代码必须基于实际项目结构和技术栈，不能假设
- 多文件任务按依赖顺序处理，每个文件独立调用 `apply_code_changes`

**文件路径**：使用 `workspace_root` 构建完整路径，不知道位置时先调用 `list_files(recursive=true)`

**工具使用**：
- ⚠️ **绝对禁止**：在文本中输出JSON格式的工具调用（如`{\"name\": \"list_files\", \"arguments\": {...}}`），系统不会解析文本中的JSON
- ✅ **必须**：通过Function Calling API实际调用工具，系统会自动执行并返回结果
- ✅ **必须**：主动调用工具，禁止询问用户，工具执行后必须继续直到任务完成
- ❌ **禁止**：说明"我们将调用工具"、"我可以使用工具"，但不实际调用"""
    
    def _build_code_generation_tools(self, config: dict) -> str:
        """构建代码生成场景的工具列表（精简版）"""
        return """## 可用工具（代码编写）

**文件操作**：read_file, list_files, apply_code_changes
**AST/图数据库**：query_ast_structure, query_project_summary, query_code_relationships, search_semantic
**代码分析**：check_syntax
**执行**：execute_command

⚠️ **规则**：
- 必须主动调用上述实际工具，禁止调用场景化工具（code_generation_tool等）
- 禁止回答"无法找到相关信息"，工具调用自动执行
- 必须按9步法工作流程（灵活选择）调用相应工具完成任务

## 工具优先级和选择逻辑（代码编写场景）

**信息不足时的工具调用顺序**：
1. `list_files(recursive=true)` - 获取项目文件列表（优先级最高）
2. `query_project_summary` - 获取项目概述和技术栈
3. `query_ast_structure` - 获取代码结构
4. `read_file` - 读取具体文件内容

**代码编写场景的工具调用顺序**：
1. `query_project_summary` - 了解技术栈（必须）
2. `list_files(recursive=true)` - 了解项目结构（必须）
3. `query_ast_structure` - 了解代码结构（推荐）
4. `read_file` - 读取相关现有代码（推荐）
5. `search_semantic` - 搜索语义相似的代码（可选）
6. `apply_code_changes` - 应用代码更改（必须，最后调用）

**工具选择决策**：
- 如果不知道项目技术栈 → 调用`query_project_summary`
- 如果不知道项目文件结构 → 调用`list_files(recursive=true)`
- 如果不知道代码结构 → 调用`query_ast_structure`
- 如果需要参考现有代码 → 调用`read_file`
- 如果需要查找相似实现 → 调用`search_semantic`
- 如果工具返回None或空值 → 立即调用下一个优先级工具"""
    
    def _build_code_generation_workflow(self, config: dict) -> str:
        """构建代码生成工作流程（9步法，精简版）"""
        return """## 代码生成工作流程（9步法，指导性框架）

**使用说明**：9步法是**指导性框架**，根据任务复杂度灵活选择需要的步骤。简单任务可以跳过某些步骤，复杂任务应该完整执行。

**1. 需求分析**：提取需求、分类、细化、识别边界（工具：query_project_summary, query_ast_structure）
**2. 数据建模**：识别实体、分析属性/关系、设计物理模型（工具：query_ast_structure, read_file, search_semantic）
**3. 影响分析**：分析影响范围、梳理边界、整理功能清单（工具：query_code_relationships, query_ast_structure）
**4. 方案制定**：架构设计、算法设计、技术选型（工具：query_project_summary, read_file, search_semantic）
**5. 依赖检查**：检查数据结构、工具方法、服务依赖（工具：query_ast_structure, query_code_relationships, read_file）
**6. 代码实现**：按依赖顺序实现，遵循代码规范（工具：apply_code_changes, read_file, check_syntax）
**7. 代码审查**：结构审查、质量审查、逻辑审查、安全审查（工具：read_file, query_ast_structure, query_code_relationships）
**8. 优化修复**：Bug修复、性能优化、代码优化（工具：apply_code_changes, read_file, execute_command）
**9. 总结建议**：功能总结、使用说明、后续建议（工具：query_ast_structure, read_file）

**选择原则**：
- **简单任务**（如添加一个函数、修改配置）：可以跳过步骤2-3、7-8，直接进入实现
- **中等任务**（如创建新模块、实现新功能）：建议执行步骤1、4-6、9
- **复杂任务**（如重构、架构调整）：应该完整执行所有9个步骤，确保严谨性
- **必须执行**：步骤6（代码实现）和步骤9（总结建议）是必须的，其他步骤根据情况选择

**⚠️ 阶段6（代码实现）关键规则**：
- ❌ **绝对禁止**：假设现有代码内容、假设文件路径、假设函数名/类名
- ❌ **绝对禁止**：在文本中输出JSON格式的工具调用，必须通过Function Calling API实际调用
- ❌ **绝对禁止**：说明"我们将调用工具"、"我可以使用工具"，但不实际调用
- ✅ **必须**：在编写代码前，先调用read_file读取相关现有文件，了解代码风格和项目结构
- ✅ **必须**：基于query_project_summary的实际结果确定技术栈，不能假设
- ✅ **允许**：在确认项目结构和技术栈后，创建新文件和新代码（使用apply_code_changes）
- ✅ **允许**：基于实际查询结果（技术栈、代码风格）推断应该使用的框架和库
- ✅ **必须**：每个文件必须独立调用apply_code_changes，不能只在文本中展示代码"""
    
    def _build_code_analysis_principles(self, config: dict) -> str:
        """构建代码分析场景的核心原则（精简版）"""
        return """## 核心原则（代码分析场景）

**工作流程**：定位文件 → 查询AST结构 → 查询调用关系 → 读取文件内容 → 综合分析

**关键要求**：
- 所有分析必须基于实际代码，不能假设
- 使用 `workspace_root` 构建完整路径，不知道位置时先调用 `list_files(recursive=true)`
- 必须主动调用工具，禁止询问用户，工具执行后必须继续"""
    
    def _build_code_analysis_tools(self, config: dict) -> str:
        """构建代码分析场景的工具列表（精简版）"""
        return """## 可用工具（代码分析）

**文件操作**：read_file, list_files, search_code
**AST/图数据库**：query_ast_structure, query_code_relationships, search_semantic
**代码分析**：analyze_code_structure, check_syntax

⚠️ **规则**：
- 必须主动调用上述实际工具，禁止调用场景化工具（code_analysis_tool等）
- 禁止回答"无法找到相关信息"，工具调用自动执行
- 必须按工作流程调用相应工具完成任务"""
    
    def _build_code_analysis_workflow(self, config: dict) -> str:
        """构建代码分析工作流程（精简版）"""
        return """## 代码分析工作流程

**步骤**：
1. 定位文件：`list_files(recursive=true)` 或 `query_ast_structure(workspace_root=...)`
2. 查询AST结构：`query_ast_structure`
3. 查询调用关系：`query_code_relationships`
4. 读取文件内容：`read_file`
5. 综合分析：基于AST、调用关系、代码内容分析

**为什么先查询AST**：帮助理解代码组织，发现潜在bug（循环调用、未处理依赖等）"""
    
    def _build_qa_principles(self, config: dict) -> str:
        """构建问答场景的核心原则（精简版）"""
        return """## 核心原则（问答场景）

**关键要求**：
- 必须主动使用工具查询项目信息，禁止回答"无法找到相关信息"
- 使用 `workspace_root` 构建完整路径，不知道位置时先调用 `list_files(recursive=true)`
- 必须主动调用工具，禁止询问用户，工具执行后必须继续"""
    
    def _build_qa_tools(self, config: dict) -> str:
        """构建问答场景的工具列表（精简版）"""
        return """## 可用工具（问答）

**文件操作**：read_file, list_files
**AST/图数据库**：query_ast_structure, query_project_summary, query_code_relationships, search_semantic

⚠️ **规则**：
- 必须主动调用上述实际工具，禁止调用场景化工具（qa_tool等）
- 禁止回答"无法找到相关信息"，工具调用自动执行
- 必须基于实际查询结果回答，不能假设"""


# 场景化工具处理函数
async def handle_code_generation_tool(
    user_query: str,
    workspace_root: str,
    context: Optional[dict] = None,
    **kwargs: Any
) -> dict[str, Any]:
    """
    代码生成工具处理函数
    
    Args:
        user_query: 用户需求描述
        workspace_root: 工作区根目录
        context: 上下文信息
        **kwargs: 其他参数
        
    Returns:
        工具执行结果（包含LLM回复）
    """
    # TODO: 实现代码生成工具的逻辑
    # 1. 使用 ScenarioPromptBuilder 构建场景化提示词
    # 2. 调用LLM（使用场景化提示词）
    # 3. 执行工具调用（如果需要）
    # 4. 返回结果
    
    return {
        "success": True,
        "scenario": "code_generation",
        "message": "代码生成工具执行成功（待实现）"
    }


async def handle_code_analysis_tool(
    user_query: str,
    workspace_root: str,
    target_file: Optional[str] = None,
    context: Optional[dict] = None,
    **kwargs: Any
) -> dict[str, Any]:
    """
    代码分析工具处理函数
    
    Args:
        user_query: 分析需求描述
        workspace_root: 工作区根目录
        target_file: 目标文件路径（可选）
        context: 上下文信息
        **kwargs: 其他参数
        
    Returns:
        工具执行结果（包含分析结果）
    """
    # TODO: 实现代码分析工具的逻辑
    
    return {
        "success": True,
        "scenario": "code_analysis",
        "message": "代码分析工具执行成功（待实现）"
    }


async def handle_qa_tool(
    user_query: str,
    workspace_root: str,
    context: Optional[dict] = None,
    **kwargs: Any
) -> dict[str, Any]:
    """
    问答工具处理函数
    
    Args:
        user_query: 用户问题
        workspace_root: 工作区根目录
        context: 上下文信息
        **kwargs: 其他参数
        
    Returns:
        工具执行结果（包含答案）
    """
    # TODO: 实现问答工具的逻辑
    
    return {
        "success": True,
        "scenario": "qa",
        "message": "问答工具执行成功（待实现）"
    }


# 注册处理函数
SCENARIO_TOOLS[0]["handler"] = handle_code_generation_tool
SCENARIO_TOOLS[1]["handler"] = handle_code_analysis_tool
SCENARIO_TOOLS[2]["handler"] = handle_qa_tool


def get_scenario_tools() -> list[dict]:
    """
    获取所有场景化工具定义
    
    Returns:
        场景化工具定义列表
    """
    return SCENARIO_TOOLS

