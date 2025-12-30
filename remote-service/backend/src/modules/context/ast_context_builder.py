"""
AST 上下文构建器
从图数据库中查询代码结构信息，为 LLM 提供项目上下文
"""

from typing import List, Optional

from backend.src.logger import get_logger
from .entity_extractor import EntityExtractor
from .ast_query_executor import ASTQueryExecutor
from .ast_query_strategy import ASTQueryStrategy, QueryStrategy

logger = get_logger(__name__)


class ASTContextBuilder:
    """AST 上下文构建器"""
    
    def __init__(self):
        """初始化 AST 上下文构建器"""
        self.entity_extractor = EntityExtractor()
        self.query_executor = ASTQueryExecutor()
    
    async def build_context(
        self,
        workspace_root: str,
        user_query: str,
        intent_type: Optional[str] = None,
        open_files: Optional[List[str]] = None,
    ) -> str:
        """
        根据用户查询构建 AST 上下文
        
        Args:
            workspace_root: 工作区根目录
            user_query: 用户查询
            intent_type: 意图类型（GENERATE, MODIFY, ASKING, QUERY, ANALYZE, OTHER）
            open_files: 打开的文件列表
            
        Returns:
            AST 上下文字符串
        """
        try:
            # 简化：不再使用硬代码提取实体和构建AST上下文
            # 改为：只提供基础统计信息，让LLM通过工具调用自主获取详细信息
            
            # 对于特定意图（如QUERY、ANALYZE、ASKING），可以提供项目级别的统计信息
            # 但具体的类/函数列表，让LLM通过 query_ast_structure 工具获取
            
            if intent_type in ["QUERY", "ANALYZE", "ASKING"]:
                # 只提供项目级别的统计信息（轻量级）
                # 具体的类/函数列表，让LLM通过工具获取
                try:
                    project_structure = await self.query_executor.query_project_structure(
                        workspace_root,
                        max_modules=5,  # 只查询少量模块
                        max_classes=0,  # 不查询类列表，让LLM通过工具获取
                        max_functions=0,  # 不查询函数列表，让LLM通过工具获取
                    )
                    
                    # 只返回统计信息
                    stats = project_structure.get("statistics", {})
                    if stats and (stats.get("total_classes", 0) > 0 or stats.get("total_functions", 0) > 0):
                        context_parts = []
                        context_parts.append("## 项目代码统计（AST数据）")
                        context_parts.append(f"- 代码文件数: {stats.get('total_files', 0)}")
                        context_parts.append(f"- 类数量: {stats.get('total_classes', 0)}")
                        context_parts.append(f"- 函数/方法数量: {stats.get('total_functions', 0)}")
                        context_parts.append("")
                        context_parts.append("**提示**：如果需要查询具体的类列表、函数列表或代码结构，可以使用 `query_ast_structure` 工具。")
                        
                        logger.info(
                            "ast.context.statistics_only",
                            message="提供项目代码统计信息（具体结构信息通过工具获取）",
                            workspace_root=workspace_root,
                            total_files=stats.get('total_files', 0),
                            total_classes=stats.get('total_classes', 0),
                            total_functions=stats.get('total_functions', 0)
                        )
                        
                        return "\n".join(context_parts)
                except Exception as e:
                    logger.warning(
                        "ast.context.statistics.error",
                        message="获取项目统计信息失败",
                        error=str(e)
                    )
            
            # 其他情况返回空，让LLM通过工具获取信息
            logger.debug(
                "ast.context.simplified",
                message="使用简化模式，让LLM通过工具获取AST信息",
                intent_type=intent_type
            )
            return ""
            
        except Exception as e:
            logger.warning(
                "ast.context.build.error",
                message="构建 AST 上下文失败",
                error=str(e),
                exc_info=True
            )
            return ""
    
    async def _query_function_by_intent(
        self, workspace_root: str, function_name: str, intent_type: Optional[str]
    ) -> Optional[str]:
        """
        根据意图类型查询函数上下文
        
        Args:
            workspace_root: 工作区根目录
            function_name: 函数名
            intent_type: 意图类型
            
        Returns:
            函数上下文字符串
        """
        # 获取查询策略
        strategy = ASTQueryStrategy.get_strategy_for_intent(intent_type)
        params = ASTQueryStrategy.get_query_params(strategy)
        
        # 执行查询
        return await self.query_executor.query_function_context(
            workspace_root,
            function_name,
            include_callers=params.get("include_callers", False),
            include_dependencies=params.get("include_dependencies", False),
            include_similar=params.get("include_similar", False),
            include_full_context=params.get("include_full_context", False),
        )
    
    async def _query_class_by_intent(
        self, workspace_root: str, class_name: str, intent_type: Optional[str]
    ) -> Optional[str]:
        """
        根据意图类型查询类上下文
        
        Args:
            workspace_root: 工作区根目录
            class_name: 类名
            intent_type: 意图类型
            
        Returns:
            类上下文字符串
        """
        # 获取查询策略
        strategy = ASTQueryStrategy.get_strategy_for_intent(intent_type)
        params = ASTQueryStrategy.get_query_params(strategy)
        
        # 执行查询
        return await self.query_executor.query_class_context(
            workspace_root,
            class_name,
            include_inheritance=params.get("include_inheritance", False),
            include_dependencies=params.get("include_dependencies", False),
            include_similar=params.get("include_similar", False),
            include_patterns=params.get("include_patterns", False),
            include_full_context=params.get("include_full_context", False),
        )
    
    async def _query_file_by_intent(
        self, workspace_root: str, file_path: str, intent_type: Optional[str]
    ) -> Optional[str]:
        """
        根据意图类型查询文件上下文
        
        Args:
            workspace_root: 工作区根目录
            file_path: 文件路径
            intent_type: 意图类型
            
        Returns:
            文件上下文字符串
        """
        # 获取查询策略
        strategy = ASTQueryStrategy.get_strategy_for_intent(intent_type)
        params = ASTQueryStrategy.get_query_params(strategy)
        
        # 执行查询
        return await self.query_executor.query_file_context(
            workspace_root,
            file_path,
            include_dependencies=params.get("include_dependencies", False),
            include_impact=params.get("include_impact", False),
            include_similar=params.get("include_similar", False),
                    include_structure=params.get("include_structure", False),
                    include_full_context=params.get("include_full_context", False),
                )
    
    async def _query_project_structure_for_context(
        self,
        workspace_root: str,
        focus: Optional[str] = None,  # "classes", "functions", "all"
    ) -> Optional[str]:
        """
        查询项目级别的AST结构，用于通用查询
        
        Args:
            workspace_root: 工作区根目录
            focus: 关注点（"classes", "functions", "all"）
            
        Returns:
            AST上下文字符串
        """
        try:
            project_structure = await self.query_executor.query_project_structure(
                workspace_root,
                max_modules=10,
                max_classes=50 if focus in ["classes", "all", None] else 0,
                max_functions=50 if focus in ["functions", "all", None] else 0,
            )
            
            if not project_structure:
                return None
            
            context_parts = []
            
            # 模块信息
            modules = project_structure.get("modules", [])
            if modules:
                context_parts.append("## 主要模块")
                for module in modules[:10]:
                    context_parts.append(f"- {module.get('name', '')} ({module.get('file_count', 0)} 个文件)")
            
            # 类信息
            if focus in ["classes", "all", None]:
                classes = project_structure.get("core_classes", [])
                if classes:
                    context_parts.append(f"\n## 项目中的类（共 {len(classes)} 个）")
                    for cls in classes[:30]:  # 限制显示数量
                        file_path = cls.get("file_path", "")
                        context_parts.append(f"- {cls.get('name', '')} ({file_path})")
                    if len(classes) > 30:
                        context_parts.append(f"  ... 还有 {len(classes) - 30} 个类")
            
            # 函数信息
            if focus in ["functions", "all", None]:
                functions = project_structure.get("key_functions", [])
                if functions:
                    context_parts.append(f"\n## 项目中的函数/方法（共 {len(functions)} 个）")
                    for func in functions[:30]:  # 限制显示数量
                        file_path = func.get("file_path", "")
                        context_parts.append(f"- {func.get('name', '')} ({file_path})")
                    if len(functions) > 30:
                        context_parts.append(f"  ... 还有 {len(functions) - 30} 个函数/方法")
            
            # 统计信息
            stats = project_structure.get("statistics", {})
            if stats:
                context_parts.append(f"\n## 代码统计")
                context_parts.append(f"- 代码文件数: {stats.get('total_files', 0)}")
                context_parts.append(f"- 类数量: {stats.get('total_classes', 0)}")
                context_parts.append(f"- 函数/方法数量: {stats.get('total_functions', 0)}")
            
            if context_parts:
                return "\n".join(context_parts)
            
            return None
            
        except Exception as e:
            logger.warning(
                "ast.context.project_structure.error",
                message="查询项目结构失败",
                workspace_root=workspace_root,
                error=str(e)
            )
            return None

