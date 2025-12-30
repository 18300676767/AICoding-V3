"""
AST 查询执行器
执行图数据库查询，获取代码结构信息
"""

from typing import Dict, List, Optional, Any

from backend.src.logger import get_logger
from storage.graph.src.modules.connection import get_connection_manager

logger = get_logger(__name__)


class ASTQueryExecutor:
    """AST 查询执行器"""
    
    def __init__(self):
        """初始化查询执行器"""
        self.connection_manager = get_connection_manager()
    
    async def query_function_context(
        self,
        workspace_root: str,
        function_name: str,
        include_callers: bool = False,
        include_dependencies: bool = False,
        include_similar: bool = False,
        include_full_context: bool = False,
    ) -> Optional[str]:
        """
        查询函数上下文
        
        包括：
        - 函数定义（参数、返回类型）
        - 调用关系（谁调用了它，它调用了什么）
        - 所在文件和类
        
        Args:
            workspace_root: 工作区根目录
            function_name: 函数名
            include_callers: 是否包含调用者信息（用于 MODIFY 意图）
            include_dependencies: 是否包含依赖信息（用于 MODIFY 意图）
            include_similar: 是否包含相似函数（用于 GENERATE 意图）
            include_full_context: 是否包含完整上下文（用于 ASKING/QUERY 意图）
            
        Returns:
            函数上下文字符串，如果未找到则返回 None
        """
        try:
            manager = self.connection_manager
            driver = manager.get_driver()
            
            if not driver:
                await manager.connect()
                driver = manager.get_driver()
                if not driver:
                    return None
            
            # Neo4j 查询
            if manager._provider == "neo4j":
                # 支持模糊匹配：如果精确匹配失败，尝试带下划线前缀的匹配（私有方法）
                # 构建可能的函数名变体
                function_name_with_underscore = f"_{function_name}"
                function_name_with_suffix = f"{function_name}_"
                
                query = """
                MATCH (f:File {workspace: $workspace_root})<-[:CONTAINS]-(func:Function)
                WHERE func.name = $function_name 
                   OR func.name = $function_name_with_underscore
                   OR func.name = $function_name_with_suffix
                OPTIONAL MATCH (func)-[:CALLS]->(called)
                OPTIONAL MATCH (caller:Function)-[:CALLS]->(func)
                OPTIONAL MATCH (func)<-[:CONTAINS]-(parent:Class|Interface)
                RETURN func, 
                       collect(DISTINCT {type: labels(called)[0], name: called.name}) as calls,
                       collect(DISTINCT caller.name) as callers,
                       collect(DISTINCT {type: labels(parent)[0], name: parent.name}) as parents
                LIMIT 1
                """
                
                async with driver.session() as session:
                    result = await session.run(
                        query,
                        workspace_root=workspace_root,
                        function_name=function_name,
                        function_name_with_underscore=function_name_with_underscore,
                        function_name_with_suffix=function_name_with_suffix
                    )
                    record = await result.single()
                    
                    if not record:
                        return None
                    
                    func = record["func"]
                    calls = record["calls"] or []
                    callers = record["callers"] or []
                    parents = record["parents"] or []
                    
                    # 构建上下文描述
                    context_parts = [f"## 函数: {function_name}"]
                    
                    # 函数定义信息
                    if func:
                        file_path = func.get("file_path", "未知")
                        line = func.get("line", 0)
                        context_parts.append(f"- 位置: {file_path}:{line}")
                        
                        if func.get("signature"):
                            context_parts.append(f"- 签名: {func['signature']}")
                    
                    # 调用关系
                    if callers:
                        context_parts.append(f"- 被以下函数调用: {', '.join(callers[:5])}")
                        if len(callers) > 5:
                            context_parts.append(f"  (还有 {len(callers) - 5} 个调用者)")
                    
                    if calls:
                        called_items = [f"{item['name']}({item['type']})" for item in calls[:5]]
                        context_parts.append(f"- 调用了: {', '.join(called_items)}")
                        if len(calls) > 5:
                            context_parts.append(f"  (还调用了 {len(calls) - 5} 个)")
                    
                    # 所属类/接口
                    if parents:
                        parent_items = [f"{p['name']}({p['type']})" for p in parents]
                        context_parts.append(f"- 所属: {', '.join(parent_items)}")
                    
                    return "\n".join(context_parts)
            
            return None
            
        except Exception as e:
            logger.warning(
                "ast.query.function.error",
                message="查询函数上下文失败",
                function_name=function_name,
                error=str(e)
            )
            return None
    
    async def query_class_context(
        self,
        workspace_root: str,
        class_name: str,
        include_inheritance: bool = False,
        include_dependencies: bool = False,
        include_similar: bool = False,
        include_patterns: bool = False,
        include_full_context: bool = False,
    ) -> Optional[str]:
        """
        查询类上下文
        
        包括：
        - 类定义
        - 继承关系
        - 实现关系
        - 包含的方法
        
        Args:
            workspace_root: 工作区根目录
            class_name: 类名
            include_inheritance: 是否包含继承关系详情（用于 MODIFY 意图）
            include_dependencies: 是否包含依赖信息（用于 MODIFY 意图）
            include_similar: 是否包含相似类（用于 GENERATE 意图）
            include_patterns: 是否包含设计模式信息（用于 GENERATE 意图）
            include_full_context: 是否包含完整上下文（用于 ASKING/QUERY 意图）
            
        Returns:
            类上下文字符串，如果未找到则返回 None
        """
        try:
            manager = self.connection_manager
            driver = manager.get_driver()
            
            if not driver:
                await manager.connect()
                driver = manager.get_driver()
                if not driver:
                    return None
            
            # Neo4j 查询
            if manager._provider == "neo4j":
                query = """
                MATCH (f:File {workspace: $workspace_root})<-[:CONTAINS]-(cls:Class {name: $class_name})
                OPTIONAL MATCH (cls)-[:EXTENDS]->(parent:Class)
                OPTIONAL MATCH (cls)-[:IMPLEMENTS]->(interface:Interface)
                OPTIONAL MATCH (cls)-[:CONTAINS]->(method:Function)
                RETURN cls,
                       collect(DISTINCT parent.name) as parents,
                       collect(DISTINCT interface.name) as interfaces,
                       collect(DISTINCT method.name) as methods
                LIMIT 1
                """
                
                async with driver.session() as session:
                    result = await session.run(
                        query,
                        workspace_root=workspace_root,
                        class_name=class_name
                    )
                    record = await result.single()
                    
                    if not record:
                        return None
                    
                    cls = record["cls"]
                    parents = record["parents"] or []
                    interfaces = record["interfaces"] or []
                    methods = record["methods"] or []
                    
                    # 构建上下文描述
                    context_parts = [f"## 类: {class_name}"]
                    
                    # 类定义信息
                    if cls:
                        file_path = cls.get("file_path", "未知")
                        line = cls.get("line", 0)
                        context_parts.append(f"- 位置: {file_path}:{line}")
                    
                    # 继承关系
                    if parents:
                        context_parts.append(f"- 继承自: {', '.join(parents)}")
                    
                    # 实现关系
                    if interfaces:
                        context_parts.append(f"- 实现了: {', '.join(interfaces)}")
                    
                    # 方法列表（根据意图类型调整）
                    max_methods = 15 if include_full_context else (10 if include_inheritance else 5)
                    if methods:
                        context_parts.append(f"- 包含方法 ({len(methods)} 个): {', '.join(methods[:max_methods])}")
                        if len(methods) > max_methods:
                            context_parts.append(f"  (还有 {len(methods) - max_methods} 个方法)")
                        if include_dependencies:
                            context_parts.append(f"  🔗 类包含 {len(methods)} 个方法，修改时需考虑整体影响")
                    
                    return "\n".join(context_parts)
            
            return None
            
        except Exception as e:
            logger.warning(
                "ast.query.class.error",
                message="查询类上下文失败",
                class_name=class_name,
                error=str(e)
            )
            return None
    
    async def query_file_context(
        self,
        workspace_root: str,
        file_path: str,
        include_dependencies: bool = False,
        include_impact: bool = False,
        include_similar: bool = False,
        include_structure: bool = False,
        include_full_context: bool = False,
    ) -> Optional[str]:
        """
        查询文件上下文
        
        包括：
        - 文件中的类和函数
        - 文件的依赖关系
        
        Args:
            workspace_root: 工作区根目录
            file_path: 文件路径
            include_dependencies: 是否包含依赖关系（用于 MODIFY 意图）
            include_impact: 是否包含影响范围分析（用于 MODIFY 意图）
            include_similar: 是否包含相似文件（用于 GENERATE 意图）
            include_structure: 是否包含结构模式（用于 GENERATE 意图）
            include_full_context: 是否包含完整上下文（用于 ASKING/QUERY 意图）
            
        Returns:
            文件上下文字符串，如果未找到则返回 None
        """
        try:
            manager = self.connection_manager
            driver = manager.get_driver()
            
            if not driver:
                await manager.connect()
                driver = manager.get_driver()
                if not driver:
                    return None
            
            # Neo4j 查询
            if manager._provider == "neo4j":
                # 尝试多种路径匹配方式（绝对路径、相对路径、文件名）
                # 如果 file_path 只是文件名（不包含路径分隔符），则使用文件名匹配
                import os
                is_filename_only = os.sep not in file_path and '/' not in file_path
                
                if is_filename_only:
                    # 只提供了文件名，使用文件名匹配（支持大小写不敏感）
                    query = """
                    MATCH (f:File)
                    WHERE toLower(f.workspace) = toLower($workspace_root)
                       AND (toLower(f.path) ENDS WITH toLower($file_path)
                            OR toLower(f.relative_path) ENDS WITH toLower($file_path)
                            OR f.path = $file_path
                            OR f.relative_path = $file_path)
                    OPTIONAL MATCH (f)-[:CONTAINS]->(cls:Class)
                    OPTIONAL MATCH (f)-[:CONTAINS]->(func:Function)
                    OPTIONAL MATCH (f)-[:DEPENDS_ON]->(dep:File)
                    RETURN f,
                           collect(DISTINCT cls.name) as classes,
                           collect(DISTINCT func.name) as functions,
                           collect(DISTINCT dep.path) as dependencies
                    ORDER BY f.path
                    LIMIT 1
                    """
                    logger.debug(
                        "ast.query.file.filename_only",
                        message="使用文件名匹配模式",
                        file_path=file_path,
                        workspace_root=workspace_root
                    )
                else:
                    # 提供了完整路径或相对路径，使用精确匹配和包含匹配
                    query = """
                    MATCH (f:File)
                    WHERE toLower(f.workspace) = toLower($workspace_root)
                       AND (f.path = $file_path 
                            OR toLower(f.path) ENDS WITH toLower($file_path)
                            OR f.relative_path = $file_path
                            OR toLower(f.relative_path) ENDS WITH toLower($file_path))
                    OPTIONAL MATCH (f)-[:CONTAINS]->(cls:Class)
                    OPTIONAL MATCH (f)-[:CONTAINS]->(func:Function)
                    OPTIONAL MATCH (f)-[:DEPENDS_ON]->(dep:File)
                    RETURN f,
                           collect(DISTINCT cls.name) as classes,
                           collect(DISTINCT func.name) as functions,
                           collect(DISTINCT dep.path) as dependencies
                    ORDER BY f.path
                    LIMIT 1
                    """
                
                logger.debug(
                    "ast.query.file.executing",
                    message="执行文件查询",
                    file_path=file_path,
                    workspace_root=workspace_root
                )
                
                async with driver.session() as session:
                    # 记录查询参数
                    logger.debug(
                        "ast.query.file.query_params",
                        message="文件查询参数",
                        file_path=file_path,
                        workspace_root=workspace_root,
                        is_filename_only=is_filename_only
                    )
                    
                    result = await session.run(
                        query,
                        workspace_root=workspace_root,
                        file_path=file_path
                    )
                    
                    # 尝试获取所有记录（用于调试）
                    records = await result.values()
                    logger.debug(
                        "ast.query.file.query_result",
                        message="文件查询结果",
                        record_count=len(records),
                        file_path=file_path,
                        workspace_root=workspace_root
                    )
                    
                    record = await result.single()
                    
                    if not record:
                        # 尝试查询所有匹配的文件（用于调试）
                        debug_query = """
                        MATCH (f:File)
                        WHERE toLower(f.workspace) = toLower($workspace_root)
                        RETURN f.path, f.relative_path, f.workspace
                        LIMIT 10
                        """
                        debug_result = await session.run(debug_query, workspace_root=workspace_root)
                        debug_records = await debug_result.values()
                        
                        # 尝试模糊匹配：查找包含文件名的所有文件
                        fuzzy_query = """
                        MATCH (f:File)
                        WHERE toLower(f.workspace) = toLower($workspace_root)
                          AND (toLower(f.path) CONTAINS toLower($file_path)
                               OR toLower(f.relative_path) CONTAINS toLower($file_path))
                        RETURN f.path, f.relative_path
                        LIMIT 5
                        """
                        fuzzy_result = await session.run(fuzzy_query, workspace_root=workspace_root, file_path=file_path)
                        fuzzy_records = await fuzzy_result.values()
                        
                        logger.warning(
                            "ast.query.file.not_found",
                            message="文件未在图数据库中找到",
                            file_path=file_path,
                            workspace_root=workspace_root,
                            is_filename_only=is_filename_only,
                            sample_files=[r[0] for r in debug_records[:10]] if debug_records else [],
                            fuzzy_matches=[r[0] for r in fuzzy_records[:5]] if fuzzy_records else []
                        )
                        
                        # 如果模糊匹配找到了文件，使用第一个匹配的文件
                        if fuzzy_records:
                            matched_path = fuzzy_records[0][0]
                            logger.info(
                                "ast.query.file.fuzzy_match",
                                message="使用模糊匹配找到文件",
                                original_query=file_path,
                                matched_path=matched_path
                            )
                            # 重新查询，使用匹配的路径
                            exact_query = """
                            MATCH (f:File {path: $matched_path, workspace: $workspace_root})
                            OPTIONAL MATCH (f)-[:CONTAINS]->(cls:Class)
                            OPTIONAL MATCH (f)-[:CONTAINS]->(func:Function)
                            OPTIONAL MATCH (f)-[:DEPENDS_ON]->(dep:File)
                            RETURN f,
                                   collect(DISTINCT cls.name) as classes,
                                   collect(DISTINCT func.name) as functions,
                                   collect(DISTINCT dep.path) as dependencies
                            LIMIT 1
                            """
                            exact_result = await session.run(
                                exact_query,
                                matched_path=matched_path,
                                workspace_root=workspace_root
                            )
                            record = await exact_result.single()
                            if record:
                                logger.info(
                                    "ast.query.file.fuzzy_success",
                                    message="模糊匹配查询成功",
                                    matched_path=matched_path
                                )
                            else:
                                return None
                        else:
                            return None
                    
                    logger.debug(
                        "ast.query.file.found",
                        message="文件查询成功",
                        file_path=file_path,
                        classes_count=len(record.get("classes", []) or []),
                        functions_count=len(record.get("functions", []) or [])
                    )
                    
                    file_node = record.get("f")
                    classes = record.get("classes") or []
                    functions = record.get("functions") or []
                    dependencies = record.get("dependencies") or []
                    
                    # 过滤 None 值
                    classes = [c for c in classes if c]
                    functions = [f for f in functions if f]
                    dependencies = [d for d in dependencies if d]
                    
                    # 构建上下文描述
                    # 获取文件的实际路径（可能是存储的路径）
                    actual_path = file_path
                    if file_node:
                        # file_node 可能是 Node 对象，尝试获取属性
                        try:
                            if hasattr(file_node, 'get'):
                                actual_path = file_node.get("path", file_path) or file_node.get("relative_path", file_path) or file_path
                            elif isinstance(file_node, dict):
                                actual_path = file_node.get("path", file_path) or file_node.get("relative_path", file_path) or file_path
                        except:
                            pass
                    
                    context_parts = [f"## 文件: {actual_path}"]
                    
                    # 如果没有任何内容，至少说明文件存在
                    has_content = bool(classes or functions)
                    
                    if classes:
                        context_parts.append(f"- 包含类 ({len(classes)} 个): {', '.join(classes[:10])}")
                        if len(classes) > 10:
                            context_parts.append(f"  (还有 {len(classes) - 10} 个类)")
                    
                    if functions:
                        max_funcs = 15 if include_full_context else 10
                        context_parts.append(f"- 包含函数/方法 ({len(functions)} 个): {', '.join(functions[:max_funcs])}")
                        if len(functions) > max_funcs:
                            context_parts.append(f"  (还有 {len(functions) - max_funcs} 个函数/方法)")
                    
                    if not has_content:
                        context_parts.append("- 注意: 文件中未检测到类或函数定义（可能是配置文件或其他类型文件）")
                    
                    if dependencies and (include_dependencies or include_full_context):
                        max_deps = 10 if include_full_context else (5 if include_dependencies else 3)
                        context_parts.append(f"- 依赖文件 ({len(dependencies)} 个): {', '.join(dependencies[:max_deps])}")
                        if len(dependencies) > max_deps:
                            context_parts.append(f"  (还依赖 {len(dependencies) - max_deps} 个文件)")
                        if include_impact:
                            context_parts.append(f"  ⚠️ 修改此文件可能影响 {len(dependencies)} 个依赖它的文件")
                    
                    result = "\n".join(context_parts)
                    logger.debug(
                        "ast.query.file.result",
                        message="文件查询结果",
                        file_path=file_path,
                        classes_count=len(classes),
                        functions_count=len(functions),
                        result_length=len(result)
                    )
                    return result
            
            return None
            
        except Exception as e:
            logger.warning(
                "ast.query.file.error",
                message="查询文件上下文失败",
                file_path=file_path,
                error=str(e)
            )
            return None
    
    async def query_project_structure(
        self,
        workspace_root: str,
        max_modules: int = 10,
        max_classes: int = 20,
        max_functions: int = 30,
    ) -> Dict[str, Any]:
        """
        查询项目的整体结构（用于项目概述生成）
        
        包括：
        - 主要模块/包
        - 核心类（按调用关系排序）
        - 关键函数（按调用关系排序）
        - 文件统计
        
        Args:
            workspace_root: 工作区根目录
            max_modules: 最大模块数
            max_classes: 最大类数
            max_functions: 最大函数数
            
        Returns:
            项目结构字典
        """
        try:
            manager = self.connection_manager
            driver = manager.get_driver()
            
            if not driver:
                await manager.connect()
                driver = manager.get_driver()
                if not driver:
                    return {}
            
            result = {
                "modules": [],
                "core_classes": [],
                "key_functions": [],
                "statistics": {
                    "total_files": 0,
                    "total_classes": 0,
                    "total_functions": 0,
                }
            }
            
            # Neo4j 查询
            if manager._provider == "neo4j":
                async with driver.session() as session:
                    # 1. 查询文件统计
                    stats_query = """
                    MATCH (f:File {workspace: $workspace_root})
                    OPTIONAL MATCH (f)-[:CONTAINS]->(cls:Class)
                    OPTIONAL MATCH (f)-[:CONTAINS]->(func:Function)
                    RETURN count(DISTINCT f) as total_files,
                           count(DISTINCT cls) as total_classes,
                           count(DISTINCT func) as total_functions
                    """
                    stats_result = await session.run(stats_query, workspace_root=workspace_root)
                    stats_record = await stats_result.single()
                    if stats_record:
                        result["statistics"] = {
                            "total_files": stats_record.get("total_files", 0) or 0,
                            "total_classes": stats_record.get("total_classes", 0) or 0,
                            "total_functions": stats_record.get("total_functions", 0) or 0,
                        }
                    
                    # 2. 查询主要模块（按文件数量排序）
                    modules_query = """
                    MATCH (f:File {workspace: $workspace_root})
                    WITH split(f.path, '/')[0..-1] as path_parts, f
                    WHERE size(path_parts) > 0
                    WITH path_parts[0] as module_name, count(f) as file_count
                    ORDER BY file_count DESC
                    LIMIT $max_modules
                    RETURN module_name, file_count
                    """
                    modules_result = await session.run(
                        modules_query,
                        workspace_root=workspace_root,
                        max_modules=max_modules
                    )
                    async for record in modules_result:
                        result["modules"].append({
                            "name": record.get("module_name", ""),
                            "file_count": record.get("file_count", 0) or 0,
                        })
                    
                    # 3. 查询核心类（按名称排序，如果有调用关系则优先显示）
                    # 注意：CALLS 关系可能不存在，先查询基本结构，再尝试查询调用关系
                    classes_query = """
                    MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(cls:Class)
                    WITH cls, f
                    ORDER BY cls.name
                    LIMIT $max_classes
                    RETURN cls.name as class_name, 
                           f.path as file_path,
                           0 as call_count
                    """
                    classes_result = await session.run(
                        classes_query,
                        workspace_root=workspace_root,
                        max_classes=max_classes
                    )
                    async for record in classes_result:
                        result["core_classes"].append({
                            "name": record.get("class_name", ""),
                            "file_path": record.get("file_path", ""),
                            "call_count": record.get("call_count", 0) or 0,
                        })
                    
                    # 4. 查询关键函数（按名称排序）
                    # 注意：CALLS 关系可能不存在，先查询基本结构
                    functions_query = """
                    MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(func:Function)
                    WHERE func.name IS NOT NULL AND func.name <> ''
                    WITH func, f
                    ORDER BY func.name
                    LIMIT $max_functions
                    RETURN func.name as function_name,
                           f.path as file_path,
                           0 as call_count
                    """
                    functions_result = await session.run(
                        functions_query,
                        workspace_root=workspace_root,
                        max_functions=max_functions
                    )
                    async for record in functions_result:
                        result["key_functions"].append({
                            "name": record.get("function_name", ""),
                            "file_path": record.get("file_path", ""),
                            "call_count": record.get("call_count", 0) or 0,
                        })
            
            # ArangoDB 查询（类似逻辑）
            elif manager._provider == "arangodb":
                # TODO: 实现 ArangoDB 查询逻辑
                logger.warning("ast.query.project_structure.arango_not_implemented", message="ArangoDB 项目结构查询未实现")
                pass
            
            logger.info(
                "ast.query.project_structure.completed",
                message="项目结构查询完成",
                workspace_root=workspace_root,
                modules_count=len(result["modules"]),
                classes_count=len(result["core_classes"]),
                functions_count=len(result["key_functions"])
            )
            
            return result
            
        except Exception as e:
            logger.warning(
                "ast.query.project_structure.error",
                message="查询项目结构失败",
                workspace_root=workspace_root,
                error=str(e),
                exc_info=True
            )
            return {}
    
    async def list_workspace_files(self, workspace_root: str) -> List[str]:
        """
        列出工作区中所有文件的路径（用于增量同步）
        
        Args:
            workspace_root: 工作区根目录
            
        Returns:
            文件路径列表
        """
        try:
            manager = self.connection_manager
            driver = manager.get_driver()
            
            if not driver:
                await manager.connect()
                driver = manager.get_driver()
                if not driver:
                    logger.warning(
                        "ast.query.list_files.no_driver",
                        message="图数据库驱动不可用",
                        workspace_root=workspace_root,
                    )
                    return []
            
            # Neo4j 查询
            if manager._provider == "neo4j":
                query = """
                MATCH (f:File {workspace: $workspace_root})
                RETURN f.path as file_path, f.relative_path as relative_path
                ORDER BY f.path
                """
                
                async with driver.session() as session:
                    result = await session.run(query, workspace_root=workspace_root)
                    files = []
                    async for record in result:
                        file_path = record.get("file_path")
                        if file_path:
                            files.append(file_path)
                    
                    logger.info(
                        "ast.query.list_files.completed",
                        message="文件列表查询完成",
                        workspace_root=workspace_root,
                        file_count=len(files),
                    )
                    return files
            
            # ArangoDB 查询（类似逻辑）
            elif manager._provider == "arangodb":
                # TODO: 实现 ArangoDB 查询逻辑
                logger.warning("ast.query.list_files.arango_not_implemented", message="ArangoDB 文件列表查询未实现")
                return []
            
            return []
            
        except Exception as e:
            logger.error(
                "ast.query.list_files.error",
                message=f"查询文件列表失败: {str(e)}",
                workspace_root=workspace_root,
                exc_info=True,
            )
            return []

