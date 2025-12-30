"""
项目关联内容提取器
根据用户问题，从AST和图数据库中动态提取项目关联内容
"""

from typing import Any, Optional

from backend.src.logger import get_logger
from backend.src.modules.context.ast_query_executor import ASTQueryExecutor
from backend.src.modules.context.entity_extractor import EntityExtractor

logger = get_logger(__name__)


class ProjectContentExtractor:
    """项目关联内容提取器"""
    
    def __init__(self):
        """初始化提取器"""
        self.ast_executor = ASTQueryExecutor()
        self.entity_extractor = EntityExtractor()
    
    async def extract(
        self,
        user_query: str,
        workspace_root: str,
        max_ast_nodes: int = 20,
        max_related_files: int = 10,
    ) -> dict[str, Any]:
        """
        根据用户问题提取项目关联内容
        
        Args:
            user_query: 用户问题
            workspace_root: 工作区根目录
            max_ast_nodes: 最大AST节点数
            max_related_files: 最大相关文件数
            
        Returns:
            项目关联内容字典
        """
        try:
            logger.info(
                "project.content.extract.start",
                message="开始提取项目关联内容",
                workspace_root=workspace_root,
                user_query=user_query[:100]
            )
            
            # 1. 从用户问题中提取实体（类、函数、文件）
            # extract_entities 返回 List[Tuple[str, str]]，格式为 [(entity_type, entity_name), ...]
            entities_list = self.entity_extractor.extract_entities(user_query)
            
            # 转换为字典格式便于处理
            entities = {
                "classes": [],
                "functions": [],
                "files": [],
                "general_queries": [],
            }
            
            for entity_type, entity_name in entities_list:
                if entity_type == "class":
                    entities["classes"].append(entity_name)
                elif entity_type == "function":
                    entities["functions"].append(entity_name)
                elif entity_type == "file":
                    entities["files"].append(entity_name)
                elif entity_type.startswith("general_"):
                    entities["general_queries"].append((entity_type, entity_name))
            
            result = {
                "ast_nodes": [],
                "dependency_graph": "",
                "call_chain": "",
                "related_files": [],
                "project_statistics": {},
            }
            
            # 2. 如果提到了类名，查询类的AST结构
            if entities["classes"]:
                for class_name in entities["classes"][:5]:  # 限制数量
                    try:
                        ast_info = await self.ast_executor.query_class_context(
                            workspace_root,
                            class_name,
                            include_full_context=True,
                        )
                        if ast_info:
                            result["ast_nodes"].append(f"类: {class_name}\n{ast_info[:500]}")
                    except Exception as e:
                        logger.warning("project.content.extract.class_error", class_name=class_name, error=str(e))
            
            # 3. 如果提到了函数名，查询函数的AST结构和调用关系
            if entities["functions"]:
                for function_name in entities["functions"][:5]:  # 限制数量
                    try:
                        # 查询函数上下文
                        func_info = await self.ast_executor.query_function_context(
                            workspace_root,
                            function_name,
                            include_full_context=True,
                        )
                        if func_info:
                            result["ast_nodes"].append(f"函数: {function_name}\n{func_info[:500]}")
                        
                        # 查询调用关系
                        from storage.graph.src.modules.relationship import RelationshipStore
                        rel_store = RelationshipStore()
                        call_chain = await rel_store.query_call_chain("", function_name, depth=3)
                        if call_chain:
                            result["call_chain"] += f"{function_name}的调用链: {str(call_chain)[:500]}\n"
                    except Exception as e:
                        logger.warning("project.content.extract.function_error", function_name=function_name, error=str(e))
            
            # 4. 如果提到了文件名，查询文件的AST结构
            if entities["files"]:
                for file_path in entities["files"][:5]:  # 限制数量
                    try:
                        file_info = await self.ast_executor.query_file_context(
                            workspace_root,
                            file_path,
                            include_full_context=True,
                        )
                        if file_info:
                            result["ast_nodes"].append(f"文件: {file_path}\n{file_info[:500]}")
                            result["related_files"].append(file_path)
                    except Exception as e:
                        logger.warning("project.content.extract.file_error", file_path=file_path, error=str(e))
            
            # 5. 如果没有提取到具体实体，查询项目整体结构
            if not result["ast_nodes"]:
                try:
                    project_structure = await self.ast_executor.query_project_structure(
                        workspace_root,
                        max_modules=5,
                        max_classes=10,
                        max_functions=15,
                    )
                    if project_structure:
                        stats = project_structure.get("statistics", {})
                        result["project_statistics"] = {
                            "total_files": stats.get("total_files", 0),
                            "total_classes": stats.get("total_classes", 0),
                            "total_functions": stats.get("total_functions", 0),
                        }
                        
                        # 添加核心类信息
                        for cls in project_structure.get("core_classes", [])[:5]:
                            result["ast_nodes"].append(f"核心类: {cls.get('class_name')} ({cls.get('file_path')})")
                except Exception as e:
                    logger.warning("project.content.extract.project_structure_error", error=str(e))
            
            # 6. 限制输出大小
            result["ast_nodes"] = result["ast_nodes"][:max_ast_nodes]
            result["related_files"] = result["related_files"][:max_related_files]
            
            logger.info(
                "project.content.extract.completed",
                message="项目关联内容提取完成",
                ast_nodes_count=len(result["ast_nodes"]),
                related_files_count=len(result["related_files"])
            )
            
            return result
            
        except Exception as e:
            logger.error("project.content.extract.error", error=str(e), exc_info=True)
            return {
                "ast_nodes": [],
                "dependency_graph": "",
                "call_chain": "",
                "related_files": [],
                "project_statistics": {},
            }

