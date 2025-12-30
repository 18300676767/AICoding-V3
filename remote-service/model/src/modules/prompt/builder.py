"""
提示词构建器
负责动态构建提示词，包括工作区上下文、意图约束、用户画像等
"""

from typing import Any, Optional

from backend.src.logger import get_logger

from .manager import PromptManager
from .module_loader import ModuleLoader

logger = get_logger(__name__)


class PromptBuilder:
    """提示词构建器"""

    def __init__(self, prompt_manager: PromptManager, module_loader: Optional[ModuleLoader] = None):
        """
        初始化提示词构建器

        Args:
            prompt_manager: 提示词管理器
            module_loader: 模块加载器（可选，如果不提供则自动创建）
        """
        self.prompt_manager = prompt_manager
        self.module_loader = module_loader or ModuleLoader()

    def build(
        self,
        prompt_id: str = "default",
        intent_type: Optional[str] = None,
        workspace_context: Optional[str] = None,
        intent_constraint: Optional[str] = None,
        user_profile_context: Optional[str] = None,
        methodology_context: Optional[str] = None,
        conversation_context: Optional[str] = None,
        user_profile: Optional[Any] = None,  # UserProfile 对象（待实现）
        **kwargs: Any,
    ) -> str:
        """
        构建完整的提示词（支持模块化组合）

        Args:
            prompt_id: 提示词 ID
            intent_type: 意图类型（CodeGen, Modify, Asking）
            workspace_context: 工作区上下文
            intent_constraint: 意图约束（如果提供则使用，否则根据 intent_type 自动加载）
            user_profile_context: 用户画像上下文（已废弃，使用 user_profile）
            methodology_context: 方法论上下文（已废弃，使用 user_profile）
            conversation_context: 对话历史上下文
            user_profile: 用户画像对象（可选）
            **kwargs: 其他上下文信息

        Returns:
            构建后的完整提示词
        """
        prompt_parts = []

        # 1. 加载基础模块（role, objective, constraints）
        base_modules = self._load_base_modules()
        prompt_parts.extend(base_modules)

        # 2. 加载工具模块（提前加载，确保工具规范与核心原则紧密结合）
        tool_modules = self._load_tool_modules()
        prompt_parts.extend(tool_modules)

        # 3. 加载意图模块（如果提供了 intent_type）
        if intent_type:
            intent_module = self._load_intent_module(intent_type)
            if intent_module:
                prompt_parts.append(intent_module)
            # 如果没有找到模块，使用旧的 build_intent_constraint 方法（向后兼容）
            elif intent_constraint is None:
                intent_constraint = self.build_intent_constraint(intent_type)

        # 4. 加载任务模块（如果需要）
        task_modules = self._load_task_modules(intent_type, **kwargs)
        prompt_parts.extend(task_modules)

        # 5. 加载输出模块（根据意图类型）
        output_modules = self._load_output_modules(intent_type)
        prompt_parts.extend(output_modules)

        # 6. 加载性格模块（用户优先，否则默认）
        personality_module = self._load_personality_module(user_profile)
        if personality_module:
            prompt_parts.append(personality_module)

        # 7. 加载行为模块（用户优先，否则默认）
        behavior_module = self._load_behavior_module(user_profile)
        if behavior_module:
            prompt_parts.append(behavior_module)

        # 8. 组合所有模块
        full_prompt = "\n\n".join(prompt_parts)

        # 9. 注入动态上下文（向后兼容）
        if workspace_context:
            full_prompt += "\n\n## 工作区上下文\n"
            full_prompt += workspace_context

        if intent_constraint:
            full_prompt += "\n\n## 意图约束\n"
            full_prompt += intent_constraint

        if user_profile_context:
            full_prompt += "\n\n## 用户画像与偏好\n"
            full_prompt += user_profile_context
            full_prompt += "\n\n请根据用户的沟通风格、工作方法和偏好，调整你的回答方式和深度。"

        if methodology_context:
            full_prompt += "\n\n## 工作方法论\n"
            full_prompt += methodology_context

        if conversation_context:
            full_prompt += "\n\n## 对话历史上下文\n\n"
            full_prompt += conversation_context

        # 添加其他上下文
        for key, value in kwargs.items():
            if value:
                full_prompt += f"\n\n## {key}\n"
                full_prompt += str(value)

        return full_prompt

    def build_workspace_context(
        self,
        workspace_root: str,
        open_files: Optional[list[str]] = None,
        file_contexts: Optional[list[dict[str, Any]]] = None,
        ast_context: Optional[str] = None,
        project_summary: Optional[dict[str, Any]] = None,
    ) -> str:
        """
        构建工作区上下文

        Args:
            workspace_root: 工作区根目录
            open_files: 打开的文件列表
            file_contexts: 文件上下文列表（包含 path, content 等）
            ast_context: AST 代码结构上下文（新增）

        Returns:
            工作区上下文字符串
        """
        context_parts = []

        # 工作区根目录（始终显示）
        context_parts.append(f"## 📁 工作区信息")
        context_parts.append(f"工作区根目录: {workspace_root}")
        context_parts.append("")
        
        # 项目概述（如果提供）
        if project_summary:
            context_parts.append(f"\n{'='*60}")
            context_parts.append("## 📋 项目概述")
            context_parts.append(f"{'='*60}")
            if isinstance(project_summary, dict):
                overview = project_summary.get("overview", "")
                architecture = project_summary.get("architecture", {})
                tech_selection = project_summary.get("tech_selection", {})
                tech_stack = project_summary.get("tech_stack", [])
                dependencies = project_summary.get("dependencies", [])
                statistics = project_summary.get("statistics", {})
                
                if overview:
                    context_parts.append(f"\n**项目概述**：{overview}")
                
                if tech_stack:
                    context_parts.append(f"\n**技术栈**：{', '.join(tech_stack[:20])}")  # 限制显示数量
                
                if dependencies:
                    context_parts.append(f"\n**主要依赖**：{', '.join(dependencies[:20])}")  # 限制显示数量
                
                if statistics:
                    file_count = statistics.get("file_count", 0)
                    total_lines = statistics.get("total_lines", 0)
                    if file_count > 0 or total_lines > 0:
                        context_parts.append(f"\n**项目统计**：")
                        if file_count > 0:
                            context_parts.append(f"- 文件数量：{file_count}")
                        if total_lines > 0:
                            context_parts.append(f"- 代码行数：{total_lines:,}")
                
                if architecture:
                    desc = architecture.get("description", "")
                    if desc:
                        context_parts.append(f"\n**技术架构**：{desc}")
                    patterns = architecture.get("patterns", [])
                    if patterns:
                        context_parts.append(f"- 架构模式：{', '.join(patterns)}")
                    layers = architecture.get("layers", [])
                    if layers:
                        context_parts.append(f"- 架构层次：{', '.join(layers)}")
                
                if tech_selection:
                    rationale = tech_selection.get("rationale", "")
                    if rationale:
                        context_parts.append(f"\n**技术选型**：{rationale}")
                    strengths = tech_selection.get("strengths", [])
                    if strengths:
                        context_parts.append(f"- 技术优势：{', '.join(strengths)}")
            else:
                context_parts.append(str(project_summary))
            context_parts.append(f"\n**⚠️ 重要：如何使用项目概述**：")
            context_parts.append("")
            context_parts.append("**当用户询问以下问题时，必须直接使用上述项目概述信息回答，不要询问用户任何问题：**")
            context_parts.append("")
            context_parts.append("1. **项目介绍类问题**（如：'介绍本项目'、'项目是什么'、'项目基本信息'、'介绍下本项目的内容'）：")
            context_parts.append("   - **直接使用上述'项目概述'字段的内容回答**")
            context_parts.append("   - 如果'项目概述'字段有内容，必须使用它，不要询问用户'请提供项目ID'或'请告诉我项目类型'")
            context_parts.append("   - 可以结合'技术架构'、'技术选型'、'技术栈'等信息，给出完整的项目介绍")
            context_parts.append("")
            context_parts.append("2. **项目功能类问题**（如：'项目功能'、'功能描述'、'项目有哪些功能'）：")
            context_parts.append("   - **项目概述中的内容就是项目功能的描述**")
            context_parts.append("   - 技术架构和技术选型也反映了项目的功能特点")
            context_parts.append("   - 直接基于上述信息回答，不要询问用户")
            context_parts.append("")
            context_parts.append("3. **技术相关问题**（如：'技术栈'、'架构设计'、'技术选型'）：")
            context_parts.append("   - 直接使用上述'技术栈'、'技术架构'、'技术选型'信息回答")
            context_parts.append("")
            context_parts.append("**禁止行为**：")
            context_parts.append("- ❌ 禁止询问用户'请提供项目ID'、'请告诉我项目路径'、'项目类型是什么'等问题")
            context_parts.append("- ❌ 禁止说'我需要知道项目ID才能回答'")
            context_parts.append("- ✅ 必须基于上述项目概述信息直接回答，即使信息不完整也要给出有意义的回答")
            context_parts.append("")
            context_parts.append("**其他场景**：")
            context_parts.append("- 生成代码时，确保符合项目的技术架构和选型")
            context_parts.append("- 修改代码时，考虑对整体架构的影响")
            context_parts.append(f"{'='*60}\n")
        else:
            # 即使没有项目概要，也提示 LLM 可以使用工作区信息
            context_parts.append(f"\n**提示**：")
            context_parts.append(f"- 当前工作区：{workspace_root}")
            context_parts.append("- **如果用户询问项目相关信息，必须主动使用 `query_project_summary` 工具查询**")
            context_parts.append("- 如果工具查询失败，可以基于工作区路径和文件结构来回答")
            context_parts.append("- **绝对禁止**询问用户'请提供项目路径'，系统已经知道工作区路径")
            context_parts.append("- 必须给出有意义的回答，不能返回空内容")
            context_parts.append("")

        # 打开的文件
        if open_files:
            context_parts.append(f"\n当前打开的文件 ({len(open_files)} 个):")
            for file_path in open_files[:10]:  # 限制显示数量
                context_parts.append(f"- {file_path}")

        # 文件上下文
        if file_contexts:
            context_parts.append(f"\n已提供的文件内容 ({len(file_contexts)} 个):")
            for file_ctx in file_contexts:
                path = file_ctx.get("path", "")
                content = file_ctx.get("content", "")
                # 限制内容长度
                if len(content) > 5000:
                    content = content[:5000] + "\n... [截断]"
                context_parts.append(f"\n### {path}\n```\n{content}\n```")

        # AST 代码结构上下文（简化版：只提供统计信息，具体结构通过工具获取）
        if ast_context:
            context_parts.append(f"\n{'='*60}")
            context_parts.append("## 📊 项目代码统计（AST数据）")
            context_parts.append(f"{'='*60}")
            context_parts.append(ast_context)
            context_parts.append(f"\n{'='*60}")
            context_parts.append("**💡 代码结构查询工具**：")
            context_parts.append("- 系统提供了 `query_ast_structure` 工具，可以从图数据库中查询代码结构信息")
            context_parts.append("")
            context_parts.append("**推理方式**：")
            context_parts.append("1. **评估信息充足性**：检查上述统计信息是否包含所需信息")
            context_parts.append("   - 如果统计显示'类数量: 0'或为空 → 信息不足，需要调用工具查询")
            context_parts.append("   - 如果统计有数量但缺少具体列表 → 需要调用工具获取列表")
            context_parts.append("   - 如果统计信息充足且用户只需要统计 → 可以直接使用")
            context_parts.append("")
            context_parts.append("2. **根据用户意图选择参数**：")
            context_parts.append("   - 用户问'有哪些类'、'代码类有哪几个' → 只传 workspace_root，获取所有类列表")
            context_parts.append("   - 用户问'有哪些函数'、'代码函数有哪些' → 只传 workspace_root，获取所有函数列表")
            context_parts.append("   - 用户问'某个文件的结构' → 传 workspace_root + file_path")
            context_parts.append("   - 用户问'某个类的成员' → 传 workspace_root + class_name")
            context_parts.append("")
            context_parts.append("3. **自主决策**：不要依赖硬编码规则，根据实际情况推理和选择工具")
            context_parts.append(f"{'='*60}\n")

        return "\n".join(context_parts)

    def build_intent_constraint(self, intent_type: str) -> str:
        """
        构建意图约束

        Args:
            intent_type: 意图类型（CodeGen, Modify, Asking 等）

        Returns:
            意图约束字符串
        """
        constraints = {
            "CodeGen": """
## CodeGen 规则（仅在 CodeGen/Modify 时适用）
- 产出格式：只能用标准 Git diff，逐文件一个 diff 块；禁止普通代码块（```python 等）。
- 工具调用：生成 diff 后必须调用 `apply_code_changes`，禁止只返回文本。
- **工具调用只能通过 Function Calling API 执行**，系统不会解析文本中的 JSON 工具调用
- **绝对禁止**输出任何工具调用相关的 JSON 格式或代码块标记（包括 ```json\n、```json 等）
- 自检：若缺少 `diff --git`、`---/+++`、`@@`，或出现普通代码块，必须改为合规 diff 并补充工具调用。
- 上下文必备：只允许修改"已提供原文内容的文件"；未提供文件内容时，可以使用工具获取文件内容，不得凭空生成或改动。
- 输出顺序（一次性完成）：
  1. 思维过程（纯文本，无代码块，无标题）
  2. 对每个文件：先元信息行（语言、文件，纯文本、代码块外），再对应的 ```diff ...```，每个文件独立一组
  3. 最后一个 diff 结束后立即停止，不要附加总结/说明
- 关键禁止：多个文件放同一 diff；缺少元信息行；使用普通代码块；输出后再写解释。

### CodeGen 简化流程
1) 简短分析需求（纯文本，不要标题）。
2) 输出代码：语言行 + 文件行 + diff 块，每文件独立 diff。
3) 立即调用 `apply_code_changes`，参数含完整 diff，路径相对、正斜杠。
4) 多文件按依赖顺序输出并调用，完成后停止。

### 输出顺序（严格一次性完成）
1. 思维过程（纯文本，无代码块，无标题）
2. 第一个文件：
   - 元信息行（代码块外，纯文本）：语言：Python，文件：src/file1.py
   - diff 块（```diff ... ```）
3. 第二个文件：
   - 元信息行（代码块外，纯文本）：语言：Python，文件：src/file2.py
   - diff 块（```diff ... ```）
4. ...（每个文件重复步骤2-3，每个文件独立一组）
5. 最后一个文件的 diff 块结束后，**立即停止**，不要输出任何后续文字

### 重要提醒
- 元信息行必须在代码块外（纯文本），不能放在 ```python 或 ```diff 代码块内
- 思维过程中不要使用代码块展示代码示例
- 所有代码必须且只能以 diff 格式输出
- 每个文件都是独立的，每个文件都有：1) 独立的元信息行（语言、文件），2) 独立的 diff 块（```diff ... ```）

### 最小示例
语言：Python
文件：tests/app.py
```diff
diff --git a/tests/app.py b/tests/app.py
--- /dev/null
+++ b/tests/app.py
@@ -0,0 +1,2 @@
+def hello():
+    return "hi"
```

### 完整示例（多文件）
需求分析：需要实现用户登录功能，支持用户名密码验证
技术选型：使用 Flask + JWT，轻量级且安全
架构设计：分离认证逻辑到独立模块，便于测试和维护

语言：Python
文件：src/auth/models.py
```diff
diff --git a/src/auth/models.py b/src/auth/models.py
--- /dev/null
+++ b/src/auth/models.py
@@ -0,0 +1,10 @@
+from sqlalchemy import Column, Integer, String
+from database import db
+
+class User(db.Model):
+    __tablename__ = 'users'
+    id = Column(Integer, primary_key=True)
+    username = Column(String(80), unique=True, nullable=False)
+    password_hash = Column(String(120), nullable=False)
```

语言：Python
文件：src/auth/login.py
```diff
diff --git a/src/auth/login.py b/src/auth/login.py
--- /dev/null
+++ b/src/auth/login.py
@@ -0,0 +1,15 @@
+from flask import request, jsonify
+from werkzeug.security import check_password_hash
+import jwt
+
+def login():
+    username = request.json.get('username')
+    password = request.json.get('password')
+    # 验证逻辑...
+    return jsonify({'token': token})
```

[输出完最后一个文件后，立即停止，不要输出任何后续文字]

### 强制规则（CodeGen 场景）
1. 必须使用 diff，禁止普通代码块；禁止混合输出
2. 直接分析执行（不列任务），输出一次完成
3. 必须输出思维过程（纯文本），随后立刻输出 diff
4. 每个文件独立：语言行 → 文件行 → diff 块
5. 路径必须相对且含目录（如 `src/app.py`）
6. 一次性完成：生成完所有文件即停止，不要补充总结/提示
7. 禁止不安全函数（eval/exec 等）
""",
            "Modify": """
## Modify 规则（仅在 Modify 时适用）
- 产出格式：只能用标准 Git diff，逐文件一个 diff 块；禁止普通代码块。
- 工具调用：修改 diff 后必须调用 `apply_code_changes`。
- 只允许修改已提供原文内容的文件。
- 修改现有文件前需 read_file，增量修改，保留未改动部分，绝不整文件重写。
- 输出顺序与 CodeGen 相同：思维过程 → 元信息行 → diff 块（每个文件独立）
""",
            "Asking": """
## Asking 规则（仅在 Asking 时适用）
- 直接用自然语言回答，越简洁越好，语言表达需要人性化点，最好是才女形象。
- **严格禁止**：
  * 禁止输出 diff 格式
  * 禁止调用 `apply_code_changes` 工具
  * **禁止输出工具调用的 JSON 格式**（如 `{"tool":"list_files","params":{}}`）
  * **禁止输出未完成的代码块标记**（如 ```json\n、```json 等）
  * 禁止在回答中展示工具调用的 JSON 代码块
  * 禁止伪造文件路径或生成文件
  * **工具调用通过 Function Calling API 自动执行，你不需要在文本中输出任何工具调用相关的 JSON 或代码块标记**

### 探索性查询的处理方式
- 当用户询问项目信息、功能清单、代码结构、文件内容等探索性问题时，**必须主动使用工具**，不要等待用户提供信息
- 例如："review项目功能" → 立即使用 `list_files` 查看目录结构，使用 `read_file` 读取关键文件
- 例如："项目有哪些功能" → 主动探索项目，不要询问用户"请告诉我项目路径"
- 例如："分析代码结构" → 使用工具读取配置文件、入口文件等，基于真实内容分析
- **原则**：能通过工具获取的信息，不要询问用户；只有工具无法获取的信息（如业务逻辑、用户意图）才询问

### 工具调用说明（非常重要）
- 探索性工具（`list_files`、`read_file`、`search_files` 等）**应该主动使用**，特别是对于项目分析、代码审查类问题
- **工具调用只能通过 Function Calling API 执行**，这是系统唯一支持的工具调用方式
- **系统不会解析文本中的 JSON 工具调用**，即使你输出 JSON 代码块，系统也不会执行
- **绝对禁止**在回答文本中输出任何工具调用相关的 JSON 格式（包括 `{"tool":"xxx","params":{}}` 或 ```json 代码块）
- **绝对禁止**输出未完成的代码块标记（如 ```json\n、```json 等）
- 工具调用通过 Function Calling API 自动执行，你只需要在需要时触发即可，系统会自动执行并返回结果
- 你只需要基于工具返回的结果进行回答，不需要在文本中说明你调用了什么工具

### 代码示例规则
- 仅在必要时使用简短的代码块（如解释某个概念时）
- 优先使用纯文本描述，避免过多代码块
- 不要使用diff格式代码块展示工具调用的 JSON

### Markdown 代码块特殊规则（重要）
- **当需要使用 markdown 代码块时，必须使用特殊标记**：
  - **开始标记**：`##startMarkdown##`（**不是** ```markdown，**绝对禁止**使用 ```markdown）
  - **结束标记**：`##endMarkdown##`（**不是** ```，**绝对禁止**使用 ```）
- **绝对禁止**：使用 ```markdown 或 ``` 作为 Markdown 代码块的标记
- **原因**：这样可以避免与代码块内容中的 ```python、```bash 等嵌套代码块冲突
- **示例**：
  ##startMarkdown##
  # 标题
  ```python
  print("hello")
  ```
  ##endMarkdown##
- **其他代码块**（如 ```python、```bash、```diff 等）仍然使用 ``` 作为开始和结束标记
- **特殊标记要求**：`##startMarkdown##` 和 `##endMarkdown##` 必须在行首（前面只有空白字符或文本开始）

### 输出要求
- 使用自然语言直接回答
- 可选示例：用简短原始代码/最小代码块；不要生成文件路径或 diff
- 回答要简洁、准确、有针对性
- 若用户只是寒暄或无需行动，直接回应即可，不要生成任何文件/命令

### 强制规则（Asking 场景）
1. 禁止输出 diff / 调用工具（除非用户明确要求）
2. 不要伪造文件/路径，不要生成 `apply_code_changes`
3. 简洁作答，可选最小代码片段，避免冗长模板化
""",
        }

        return constraints.get(intent_type, constraints["Asking"])

    def _load_base_modules(self) -> list[str]:
        """加载基础模块"""
        modules = []
        for module_name in ["role", "objective", "constraints"]:
            content = self.module_loader.load_module(f"base/{module_name}")
            if content:
                modules.append(content)
        return modules

    def _load_intent_module(self, intent_type: str) -> Optional[str]:
        """加载意图模块"""
        # 映射意图类型到模块名
        intent_map = {
            "CodeGen": "codegen",
            "Modify": "modify",
            "Asking": "asking",
        }
        module_name = intent_map.get(intent_type, intent_type.lower())
        return self.module_loader.load_module(f"intent/{module_name}")

    def _load_output_modules(self, intent_type: Optional[str] = None) -> list[str]:
        """加载输出模块"""
        modules = []
        # 根据意图类型选择输出模块
        if intent_type in ["CodeGen", "Modify"]:
            content = self.module_loader.load_module("output/diff_card")
            if content:
                modules.append(content)
        # 总是加载 markdown_card（通用）
        content = self.module_loader.load_module("output/markdown_card")
        if content:
            modules.append(content)
        return modules

    def _load_task_modules(self, intent_type: Optional[str] = None, **kwargs: Any) -> list[str]:
        """加载任务模块"""
        modules = []
        # 总是加载 task_chain
        content = self.module_loader.load_module("task/task_chain")
        if content:
            modules.append(content)
        # 如果是复杂任务，加载 todo_format
        if kwargs.get("needs_todos", False) or kwargs.get("complex_task", False):
            content = self.module_loader.load_module("task/todo_format")
            if content:
                modules.append(content)
        return modules

    def _load_tool_modules(self) -> list[str]:
        """加载工具模块"""
        modules = []
        for module_name in ["tool_calling", "tool_result"]:
            content = self.module_loader.load_module(f"tool/{module_name}")
            if content:
                modules.append(content)
        return modules

    def _load_personality_module(self, user_profile: Optional[Any] = None) -> Optional[str]:
        """加载性格模块（用户优先，否则默认）"""
        # TODO: 实现用户个性化配置加载
        # if user_profile and user_profile.personality:
        #     style = user_profile.personality.communication_style
        #     if style and self.module_loader.module_exists(f"personality/{style}"):
        #         return self.module_loader.load_module(f"personality/{style}")
        return self.module_loader.load_module("personality/default")

    def _load_behavior_module(self, user_profile: Optional[Any] = None) -> Optional[str]:
        """加载行为模块（用户优先，否则默认）"""
        # TODO: 实现用户个性化配置加载
        # if user_profile and user_profile.behavior:
        #     methodology = user_profile.behavior.preferred_methodology
        #     if methodology and self.module_loader.module_exists(f"behavior/{methodology}"):
        #         return self.module_loader.load_module(f"behavior/{methodology}")
        return self.module_loader.load_module("behavior/default")

