"""
项目概要提炼器
使用 LLM 分析项目并生成概要
"""

import json
from typing import Any, Dict, List, Optional

from backend.src.logger import get_logger
from backend.src.modules.context.ast_query_executor import ASTQueryExecutor
from model.src.modules.adapter.factory import LLMAdapterFactory
from storage.graph.src.modules.project_storage import ProjectStorage

from .analyzer import ProjectAnalyzer

logger = get_logger(__name__)


class ProjectSummarizer:
    """项目概要提炼器"""
    
    def __init__(self):
        """初始化项目概要提炼器"""
        self.project_storage = ProjectStorage()
        self.project_analyzer = ProjectAnalyzer()
        self.ast_query_executor = ASTQueryExecutor()
        self.llm_adapter = None
    
    def _get_llm_adapter(self):
        """获取 LLM 适配器（延迟初始化）"""
        if self.llm_adapter is None:
            try:
                self.llm_adapter = LLMAdapterFactory.get_default()
            except Exception as e:
                logger.warning("project.summarizer.llm_unavailable", message="LLM 适配器不可用", error=str(e))
                self.llm_adapter = None
        return self.llm_adapter
    
    async def summarize(self, project_id: str) -> Dict[str, Any]:
        """
        生成项目概要
        
        Args:
            project_id: 项目 ID
            
        Returns:
            项目概要
        """
        try:
            # 获取项目信息
            project_info = await self.project_storage.get_project_info(project_id)
            if not project_info:
                raise ValueError(f"项目信息未找到: {project_id}")
            
            # 分析项目
            analysis = await self.project_analyzer.analyze(project_id)
            
            # 查询项目AST结构（用于生成更准确的项目概述）
            workspace_root = project_info.get("workspace_root")
            ast_structure = {}
            if workspace_root:
                try:
                    ast_structure = await self.ast_query_executor.query_project_structure(
                        workspace_root,
                        max_modules=10,
                        max_classes=20,
                        max_functions=30,
                    )
                    logger.info(
                        "project.summarizer.ast_structure.loaded",
                        message="项目AST结构已加载",
                        project_id=project_id,
                        modules_count=len(ast_structure.get("modules", [])),
                        classes_count=len(ast_structure.get("core_classes", [])),
                        functions_count=len(ast_structure.get("key_functions", []))
                    )
                except Exception as e:
                    logger.warning(
                        "project.summarizer.ast_structure.error",
                        message="查询项目AST结构失败（不影响主流程）",
                        project_id=project_id,
                        error=str(e)
                    )
            
            # 使用 LLM 生成概要
            llm_summary = await self._generate_llm_summary(project_info, analysis, ast_structure)
            
            # 合并结果
            summary = {
                "project_id": project_id,
                "workspace_root": project_info.get("workspace_root"),
                "project_type": project_info.get("project_type"),
                "analysis": analysis,
                "llm_summary": llm_summary,
            }
            
            # 详细记录生成的项目概述内容
            overview_text = ""
            if isinstance(llm_summary, dict):
                overview_text = llm_summary.get("overview", "")
                if not overview_text:
                    overview_text = str(llm_summary)[:200]  # 如果overview为空，记录前200字符
            
            logger.info(
                "project.summarizer.completed",
                message="项目概要生成完成",
                project_id=project_id,
                workspace_root=project_info.get("workspace_root"),
                project_type=project_info.get("project_type"),
                has_overview=bool(overview_text),
                overview_preview=overview_text[:100] if overview_text else "",
                ast_modules=len(ast_structure.get("modules", [])),
                ast_classes=len(ast_structure.get("core_classes", [])),
                ast_functions=len(ast_structure.get("key_functions", []))
            )
            return summary
            
        except Exception as e:
            logger.error("project.summarizer.error", message=str(e), exc_info=True)
            raise
    
    async def get_summary(self, project_id: str) -> Optional[Dict[str, Any]]:
        """
        获取项目概要（如果已生成）
        
        带详细诊断日志，帮助定位问题
        
        Args:
            project_id: 项目 ID
            
        Returns:
            项目概要，如果不存在则返回 None
        """
        logger.info("project.summarizer.get_summary.start", message="开始获取项目概要", project_id=project_id)
        
        try:
            # 诊断步骤1: 检查项目信息是否存在
            project_info = await self.project_storage.get_project_info(project_id)
            if not project_info:
                logger.warning(
                    "project.summarizer.get_summary.no_project_info",
                    message="项目信息不存在",
                    project_id=project_id
                )
                return None
            
            workspace_root = project_info.get("workspace_root")
            project_type = project_info.get("project_type", "未知")
            logger.info(
                "project.summarizer.get_summary.project_info_found",
                message="项目信息已找到",
                project_id=project_id,
                project_type=project_type,
                workspace_root=workspace_root,
                has_tech_stack=bool(project_info.get("tech_stack")),
                tech_stack_count=len(project_info.get("tech_stack", []))
            )
            
            # 诊断步骤2: 检查 AST 数据是否可用
            ast_available = False
            ast_structure = {}
            if workspace_root:
                try:
                    ast_structure = await self.ast_query_executor.query_project_structure(
                        workspace_root,
                        max_modules=1,  # 只查询少量数据用于检查
                        max_classes=1,
                        max_functions=1,
                    )
                    ast_available = bool(
                        ast_structure.get("modules") or 
                        ast_structure.get("core_classes") or 
                        ast_structure.get("key_functions")
                    )
                    logger.info(
                        "project.summarizer.get_summary.ast_check",
                        message="AST数据检查完成",
                        ast_available=ast_available,
                        modules_count=len(ast_structure.get("modules", [])),
                        classes_count=len(ast_structure.get("core_classes", [])),
                        functions_count=len(ast_structure.get("key_functions", []))
                    )
                except Exception as e:
                    logger.warning(
                        "project.summarizer.get_summary.ast_check_failed",
                        message="AST数据检查失败",
                        error=str(e)
                    )
            
            # 诊断步骤3: 检查 LLM 可用性
            llm_adapter = self._get_llm_adapter()
            llm_available = llm_adapter is not None
            logger.info(
                "project.summarizer.get_summary.llm_check",
                message="LLM可用性检查完成",
                llm_available=llm_available
            )
            
            # 生成概述
            summary = await self.summarize(project_id)
            
            # 诊断步骤4: 检查生成结果
            llm_summary = summary.get("llm_summary", {})
            has_overview = bool(llm_summary.get("overview"))
            overview_preview = llm_summary.get("overview", "")[:100] if has_overview else ""
            
            logger.info(
                "project.summarizer.get_summary.completed",
                message="项目概要获取完成",
                project_id=project_id,
                has_overview=has_overview,
                overview_preview=overview_preview,
                ast_used=ast_available,
                llm_used=llm_available,
                has_architecture=bool(llm_summary.get("architecture")),
                has_tech_selection=bool(llm_summary.get("tech_selection"))
            )
            
            return summary
            
        except Exception as e:
            logger.error(
                "project.summarizer.get_summary.error",
                message="获取项目概要失败",
                project_id=project_id,
                error=str(e),
                exc_info=True
            )
            return None
    
    async def _generate_llm_summary(
        self,
        project_info: Dict[str, Any],
        analysis: Dict[str, Any],
        ast_structure: Dict[str, Any] = None,
    ) -> Dict[str, Any]:
        """使用 LLM 生成项目概要"""
        llm_adapter = self._get_llm_adapter()
        if not llm_adapter:
            logger.warning("project.summarizer.llm_unavailable", message="LLM 不可用，使用降级策略生成概要")
            return self._generate_fallback_summary(project_info, analysis, ast_structure)
        
        try:
            # 构建提示词（包含AST结构信息）
            prompt = self._build_prompt(project_info, analysis, ast_structure or {})
            
            # 调用 LLM
            messages = [
                {
                    "role": "system",
                    "content": "你是一个专业的软件架构分析师。请根据项目信息，生成详细的项目概要，包括：\n1. 项目概述（包含项目功能、用途、核心价值）\n2. 技术架构（架构模式、层次结构）\n3. 技术选型（技术栈、选型理由）\n4. 技术清单和第三方库分析\n\n特别地，项目概述部分必须包含项目的功能描述，说明项目的主要功能、用途和核心价值。",
                },
                {
                    "role": "user",
                    "content": prompt,
                },
            ]
            
            response = await llm_adapter.chat(
                messages=messages,
                temperature=0.7,
                max_tokens=2000,
            )
            
            # 解析 LLM 响应
            summary_text = response.message or ""
            
            # 尝试解析 JSON（如果 LLM 返回 JSON）
            try:
                summary_json = json.loads(summary_text)
                logger.info(
                    "project.summarizer.llm_success",
                    message="LLM 生成概要成功",
                    has_overview=bool(summary_json.get("overview")),
                    overview_preview=summary_json.get("overview", "")[:100] if summary_json.get("overview") else ""
                )
                return summary_json
            except json.JSONDecodeError:
                # 如果不是 JSON，返回文本
                logger.info(
                    "project.summarizer.llm_success_text",
                    message="LLM 返回文本格式（非JSON）",
                    text_preview=summary_text[:100]
                )
                return {
                    "overview": summary_text,
                    "architecture": analysis.get("architecture", {}),
                    "tech_stack": analysis.get("tech_list", []),
                }
                
        except Exception as e:
            # 检查是否是连接错误
            error_type = type(e).__name__
            error_message = str(e)
            is_connection_error = any(keyword in error_message.lower() for keyword in [
                "connection", "connect", "timeout", "unreachable", "refused", "failed"
            ]) or "ConnectError" in error_type or "ConnectionError" in error_type
            
            if is_connection_error:
                logger.warning(
                    "project.summarizer.llm_connection_error",
                    message="LLM 连接失败，使用降级策略生成概要",
                    error_type=error_type,
                    error_message=error_message[:200]
                )
            else:
                logger.error(
                    "project.summarizer.llm_error",
                    message="LLM 生成概要失败，使用降级策略",
                    error_type=error_type,
                    error_message=error_message[:200],
                    exc_info=True
                )
            
            return self._generate_fallback_summary(project_info, analysis, ast_structure)
    
    def _build_prompt(
        self,
        project_info: Dict[str, Any],
        analysis: Dict[str, Any],
        ast_structure: Dict[str, Any] = None,
    ) -> str:
        """构建 LLM 提示词"""
        # 防御性检查：确保 project_info 是字典
        if not isinstance(project_info, dict):
            logger.warning("project.summarizer.invalid_project_info", message="项目信息不是字典类型", type=type(project_info).__name__)
            # 如果是字符串，尝试解析 JSON
            if isinstance(project_info, str):
                try:
                    project_info = json.loads(project_info)
                except (json.JSONDecodeError, TypeError):
                    project_info = {}
            else:
                project_info = {}
        
        # 确保 statistics 是字典
        statistics = project_info.get('statistics', {}) if isinstance(project_info, dict) else {}
        if not isinstance(statistics, dict):
            if isinstance(statistics, str):
                try:
                    statistics = json.loads(statistics)
                except (json.JSONDecodeError, TypeError):
                    statistics = {}
            else:
                statistics = {}
        
        prompt = f"""请分析以下项目信息，生成详细的项目概要。

## 项目基本信息
- 项目类型: {project_info.get('project_type', 'unknown')}
- 工作区根目录: {project_info.get('workspace_root', 'unknown')}
- 技术栈: {', '.join(project_info.get('tech_stack', []))}

## 项目统计
- 文件数量: {statistics.get('file_count', 0)}
- 代码行数: {statistics.get('total_lines', 0)}
- 总大小: {statistics.get('total_size', 0)} 字节

## 技术架构分析
- 架构类型: {analysis.get('architecture', {}).get('type', 'unknown')}
- 架构模式: {', '.join(analysis.get('architecture', {}).get('patterns', []))}
- 架构层次: {', '.join(analysis.get('architecture', {}).get('layers', []))}

## 技术选型
- 语言: {analysis.get('tech_selection', {}).get('language', 'unknown')}
- 框架: {analysis.get('tech_selection', {}).get('framework', 'unknown')}
- 数据库: {analysis.get('tech_selection', {}).get('database', 'unknown')}
- 构建工具: {analysis.get('tech_selection', {}).get('build_tool', 'unknown')}
- 测试框架: {analysis.get('tech_selection', {}).get('test_framework', 'unknown')}

## 依赖列表
{', '.join(project_info.get('dependencies', [])[:30])}

## 项目代码结构（基于AST分析）
"""
        
        # 添加AST结构信息
        if ast_structure:
            ast_parts = []
            
            # 统计信息
            stats = ast_structure.get("statistics", {})
            if stats:
                ast_parts.append(f"- 代码文件数: {stats.get('total_files', 0)}")
                ast_parts.append(f"- 类数量: {stats.get('total_classes', 0)}")
                ast_parts.append(f"- 函数/方法数量: {stats.get('total_functions', 0)}")
            
            # 主要模块
            modules = ast_structure.get("modules", [])
            if modules:
                ast_parts.append(f"\n- 主要模块 ({len(modules)} 个):")
                for module in modules[:5]:  # 只显示前5个
                    ast_parts.append(f"  * {module.get('name', '')} ({module.get('file_count', 0)} 个文件)")
            
            # 核心类
            core_classes = ast_structure.get("core_classes", [])
            if core_classes:
                ast_parts.append(f"\n- 核心类 ({len(core_classes)} 个，按调用关系排序):")
                for cls in core_classes[:10]:  # 只显示前10个
                    call_count = cls.get("call_count", 0)
                    if call_count > 0:
                        ast_parts.append(f"  * {cls.get('name', '')} (被调用 {call_count} 次) - {cls.get('file_path', '')}")
                    else:
                        ast_parts.append(f"  * {cls.get('name', '')} - {cls.get('file_path', '')}")
            
            # 关键函数
            key_functions = ast_structure.get("key_functions", [])
            if key_functions:
                ast_parts.append(f"\n- 关键函数 ({len(key_functions)} 个，按调用关系排序):")
                for func in key_functions[:15]:  # 只显示前15个
                    call_count = func.get("call_count", 0)
                    if call_count > 0:
                        ast_parts.append(f"  * {func.get('name', '')} (被调用 {call_count} 次) - {func.get('file_path', '')}")
                    else:
                        ast_parts.append(f"  * {func.get('name', '')} - {func.get('file_path', '')}")
            
            if ast_parts:
                prompt += "\n" + "\n".join(ast_parts) + "\n"
        
        prompt += """
请生成以下格式的项目概要（JSON 格式）：
{{
  "overview": "项目整体概述（必须包含项目的主要功能、用途和核心价值，2-3句话）",
  "architecture": {{
    "description": "技术架构描述（说明架构如何支持项目功能）",
    "patterns": ["架构模式列表"],
    "layers": ["架构层次列表"]
  }},
  "tech_selection": {{
    "rationale": "技术选型理由（说明技术选型如何支持项目功能）",
    "strengths": ["技术优势"],
    "considerations": ["注意事项"]
  }},
  "key_dependencies": {{
    "core": ["核心依赖"],
    "utilities": ["工具库"],
    "recommendations": ["建议"]
  }}
}}

**重要**：overview 字段必须包含项目的功能描述，说明项目的主要功能、用途和核心价值。这是用户询问"项目功能"时的主要信息来源。
"""
        return prompt
    
    def _generate_fallback_summary(
        self,
        project_info: Dict[str, Any],
        analysis: Dict[str, Any],
        ast_structure: Dict[str, Any] = None,
    ) -> Dict[str, Any]:
        """
        生成降级项目概述（当 LLM 不可用时）
        
        基于项目信息、分析结果和 AST 结构生成结构化概述
        
        Args:
            project_info: 项目信息
            analysis: 项目分析结果
            ast_structure: AST 结构信息
            
        Returns:
            降级概述字典
        """
        overview_parts = []
        
        # 1. 基于项目类型
        project_type = project_info.get("project_type", "未知类型")
        if project_type != "未知类型":
            overview_parts.append(f"这是一个 {project_type} 项目")
        
        # 2. 基于技术栈
        tech_stack = project_info.get("tech_stack", [])
        if tech_stack:
            main_techs = tech_stack[:5]
            overview_parts.append(f"使用技术栈: {', '.join(main_techs)}")
        
        # 3. 基于 AST 结构（如果有）
        if ast_structure:
            modules = ast_structure.get("modules", [])
            if modules:
                module_names = [m.get("name", "") for m in modules[:3] if m.get("name")]
                if module_names:
                    overview_parts.append(f"主要模块包括: {', '.join(module_names)}")
            
            core_classes = ast_structure.get("core_classes", [])
            if core_classes:
                class_names = [c.get("name", "") for c in core_classes[:5] if c.get("name")]
                if class_names:
                    overview_parts.append(f"核心类包括: {', '.join(class_names)}")
        
        # 4. 基于架构分析
        architecture = analysis.get("architecture", {})
        if architecture:
            arch_type = architecture.get("type")
            patterns = architecture.get("patterns", [])
            if arch_type and arch_type != "unknown":
                overview_parts.append(f"采用 {arch_type} 架构")
            if patterns:
                overview_parts.append(f"使用架构模式: {', '.join(patterns[:3])}")
        
        # 5. 基于统计信息
        statistics = project_info.get("statistics", {})
        file_count = statistics.get("file_count", 0)
        if file_count > 0:
            overview_parts.append(f"包含 {file_count} 个文件")
        
        # 组合概述
        overview = "。".join(overview_parts) + "。" if overview_parts else "项目信息正在加载中，暂时无法提供详细概述。"
        
        logger.info(
            "project.summarizer.fallback_summary.generated",
            message="降级概述已生成",
            overview_preview=overview[:100],
            parts_count=len(overview_parts)
        )
        
        return {
            "overview": overview,
            "architecture": architecture,
            "tech_selection": analysis.get("tech_selection", {}),
            "key_dependencies": {
                "core": project_info.get("dependencies", [])[:10],
            },
        }

