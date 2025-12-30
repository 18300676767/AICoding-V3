"""
查询AST结构工具
查询文件、类、函数的AST结构信息
"""

from typing import Any, Optional

from backend.src.logger import get_logger
from storage.graph.src.modules.embedding import get_embedding_generator
from storage.graph.src.modules.vector_index import get_vector_index
from backend.src.modules.context.ast_query_executor import ASTQueryExecutor

logger = get_logger(__name__)


async def query_ast_structure(
    workspace_root: str,
    file_path: Optional[str] = None,
    class_name: Optional[str] = None,
    function_name: Optional[str] = None,
    include_methods: bool = True,
    include_properties: bool = True,
) -> dict[str, Any]:
    """
    查询代码结构
    
    Args:
        workspace_root: 工作区根目录
        file_path: 文件路径（可选），如果提供则查询该文件的结构
        class_name: 类名（可选），如果提供则查询该类的结构
        function_name: 函数名（可选），如果提供则查询该函数的结构
        include_methods: 是否包含方法
        include_properties: 是否包含属性
        
    Returns:
        代码结构信息
    """
    try:
        executor = ASTQueryExecutor()
        
        result = {
            "workspace_root": workspace_root,
            "file_path": file_path,
            "classes": [],
            "functions": [],
        }
        
        # 如果只传了 workspace_root，查询项目所有类/函数
        if not file_path and not class_name and not function_name:
            project_structure = await executor.query_project_structure(
                workspace_root,
                max_modules=10,
                max_classes=100,  # 返回所有类
                max_functions=100,  # 返回所有函数
            )
            
            if project_structure:
                # 直接从图数据库查询包含行号的信息（优化：一次查询获取所有信息）
                manager = executor.connection_manager
                driver = manager.get_driver()
                
                if not driver:
                    await manager.connect()
                    driver = manager.get_driver()
                
                if driver and manager._provider == "neo4j":
                    async with driver.session() as session:
                        # 查询类的行号信息（批量查询，提高效率）
                        classes_query = """
                        MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(cls:Class)
                        WHERE cls.name IN $class_names
                        RETURN cls.name as name, f.path as file_path, cls.start_line as start_line, cls.end_line as end_line
                        """
                        class_names = [cls.get("class_name", "") for cls in project_structure.get("core_classes", []) if cls.get("class_name")]
                        if class_names:
                            classes_result = await session.run(
                                classes_query,
                                workspace_root=workspace_root,
                                class_names=class_names
                            )
                            classes_map = {}
                            async for record in classes_result:
                                classes_map[record["name"]] = {
                                    "name": record["name"],
                                    "file_path": record["file_path"],
                                    "start_line": record.get("start_line", 0) or 0,
                                    "end_line": record.get("end_line", 0) or 0,
                                }
                            # 保持原有顺序，如果查询不到行号则使用默认值0
                            result["classes"] = [
                                classes_map.get(
                                    cls.get("class_name", ""),
                                    {
                                        "name": cls.get("class_name", ""),
                                        "file_path": cls.get("file_path", ""),
                                        "start_line": 0,
                                        "end_line": 0,
                                    }
                                )
                                for cls in project_structure.get("core_classes", [])
                            ]
                        else:
                            result["classes"] = []
                        
                        # 查询函数的行号信息（批量查询，提高效率）
                        functions_query = """
                        MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(func:Function)
                        WHERE func.name IN $function_names
                        RETURN func.name as name, f.path as file_path, func.start_line as start_line, func.end_line as end_line
                        """
                        function_names = [func.get("function_name", "") for func in project_structure.get("key_functions", []) if func.get("function_name")]
                        if function_names:
                            functions_result = await session.run(
                                functions_query,
                                workspace_root=workspace_root,
                                function_names=function_names
                            )
                            functions_map = {}
                            async for record in functions_result:
                                functions_map[record["name"]] = {
                                    "name": record["name"],
                                    "file_path": record["file_path"],
                                    "start_line": record.get("start_line", 0) or 0,
                                    "end_line": record.get("end_line", 0) or 0,
                                }
                            # 保持原有顺序，如果查询不到行号则使用默认值0
                            result["functions"] = [
                                functions_map.get(
                                    func.get("function_name", ""),
                                    {
                                        "name": func.get("function_name", ""),
                                        "file_path": func.get("file_path", ""),
                                        "start_line": 0,
                                        "end_line": 0,
                                    }
                                )
                                for func in project_structure.get("key_functions", [])
                            ]
                        else:
                            result["functions"] = []
                else:
                    # 如果无法连接图数据库，返回基本信息（不包含行号）
                    result["classes"] = [
                        {
                            "name": cls.get("class_name", ""),
                            "file_path": cls.get("file_path", ""),
                            "start_line": 0,
                            "end_line": 0,
                        }
                        for cls in project_structure.get("core_classes", [])
                    ]
                    result["functions"] = [
                        {
                            "name": func.get("function_name", ""),
                            "file_path": func.get("file_path", ""),
                            "start_line": 0,
                            "end_line": 0,
                        }
                        for func in project_structure.get("key_functions", [])
                    ]
                result["statistics"] = project_structure.get("statistics", {})
                logger.info(
                    "tool.query_ast_structure.project_level",
                    message="查询项目级别代码结构",
                    workspace_root=workspace_root,
                    classes_count=len(result["classes"]),
                    functions_count=len(result["functions"])
                )
                return result
        
        # 如果指定了文件路径，查询文件结构
        if file_path:
            # 直接查询文件的结构化数据
            manager = executor.connection_manager
            driver = manager.get_driver()
            
            if not driver:
                await manager.connect()
                driver = manager.get_driver()
            
            if driver and manager._provider == "neo4j":
                async with driver.session() as session:
                    # 查询文件中的类和函数（包含行号信息）
                    query = """
                    MATCH (f:File)
                    WHERE toLower(f.workspace) = toLower($workspace_root)
                       AND (f.path = $file_path 
                            OR toLower(f.path) ENDS WITH toLower($file_path)
                            OR f.relative_path = $file_path
                            OR toLower(f.relative_path) ENDS WITH toLower($file_path))
                    OPTIONAL MATCH (f)-[:CONTAINS]->(cls:Class)
                    OPTIONAL MATCH (f)-[:CONTAINS]->(func:Function)
                    RETURN f.path as file_path,
                           collect(DISTINCT {name: cls.name, start_line: cls.start_line, end_line: cls.end_line}) as classes,
                           collect(DISTINCT {name: func.name, start_line: func.start_line, end_line: func.end_line}) as functions
                    LIMIT 1
                    """
                    query_result = await session.run(
                        query,
                        workspace_root=workspace_root,
                        file_path=file_path
                    )
                    record = await query_result.single()
                    
                    if record:
                        result["file_path"] = record["file_path"]
                        # 处理类信息（包含行号）
                        classes_data = record.get("classes") or []
                        result["classes"] = [
                            {
                                "name": cls.get("name", ""),
                                "file_path": record["file_path"],
                                "start_line": cls.get("start_line", 0),
                                "end_line": cls.get("end_line", 0),
                            }
                            for cls in classes_data if cls.get("name")
                        ]
                        # 处理函数信息（包含行号）
                        functions_data = record.get("functions") or []
                        result["functions"] = [
                            {
                                "name": func.get("name", ""),
                                "file_path": record["file_path"],
                                "start_line": func.get("start_line", 0),
                                "end_line": func.get("end_line", 0),
                            }
                            for func in functions_data if func.get("name")
                        ]
                        logger.info(
                            "tool.query_ast_structure.file",
                            message="查询文件结构成功",
                            file_path=file_path,
                            classes_count=len(result["classes"]),
                            functions_count=len(result["functions"])
                        )
                    else:
                        logger.warning(
                            "tool.query_ast_structure.file_not_found",
                            message="文件未找到",
                            file_path=file_path,
                            workspace_root=workspace_root
                        )
        
        # 如果指定了类名，查询类结构（内部自动使用向量搜索）
        if class_name:
            # 1. 优先使用向量搜索（支持自然语言和私有类）
            try:
                embedding_generator = get_embedding_generator()
                query_embedding = await embedding_generator.generate_embedding(class_name)
                
                if query_embedding:
                    vector_index = get_vector_index()
                    similar_classes = await vector_index.query_similar_classes(
                        query_vector=query_embedding,
                        workspace_root=workspace_root,
                        limit=1,  # 只取最相似的一个
                        similarity_threshold=0.7,
                    )
                    
                    if similar_classes:
                        # 使用向量搜索结果
                        item = similar_classes[0]
                        props = item.get("properties", {})
                        actual_class_name = props.get("name", class_name)
                        
                        # 将绝对路径转换为相对路径（相对于workspace_root）
                        file_path_abs = props.get("file_path", "")
                        file_path_rel = file_path_abs
                        if file_path_abs and workspace_root:
                            try:
                                from pathlib import Path
                                # 标准化路径（处理Windows路径分隔符）
                                abs_path = Path(file_path_abs.replace("\\", "/")).resolve()
                                workspace_path = Path(workspace_root.replace("\\", "/")).resolve()
                                if abs_path.is_absolute() and abs_path.is_relative_to(workspace_path):
                                    file_path_rel = str(abs_path.relative_to(workspace_path)).replace("\\", "/")
                                    logger.debug(
                                        "tool.query_ast_structure.path_converted",
                                        message="路径转换成功（向量搜索）",
                                        absolute_path=file_path_abs,
                                        relative_path=file_path_rel,
                                        workspace_root=workspace_root,
                                    )
                            except (ValueError, AttributeError) as e:
                                # 如果转换失败，使用原始路径
                                logger.warning(
                                    "tool.query_ast_structure.path_conversion_failed",
                                    message="路径转换失败（向量搜索），使用原始路径",
                                    absolute_path=file_path_abs,
                                    workspace_root=workspace_root,
                                    error=str(e),
                                )
                        
                        # 查询类上下文
                        class_context = await executor.query_class_context(
                            workspace_root=workspace_root,
                            class_name=actual_class_name,
                            include_inheritance=True,
                            include_dependencies=False,
                            include_full_context=True,
                        )
                        
                        if class_context:
                            result["class_context"] = class_context
                        
                        result["class_info"] = {
                            "name": actual_class_name,
                            "file_path": file_path_rel,  # 使用相对路径
                            "file_path_absolute": file_path_abs,  # 保留绝对路径作为参考
                            "start_line": props.get("start_line", 0) or 0,
                            "end_line": props.get("end_line", 0) or 0,
                            "similarity_score": item.get("similarity_score", 0.0),
                        }
                        
                        logger.info(
                            "tool.query_ast_structure.class_vector_search",
                            message="使用向量搜索查询类成功",
                            query=class_name,
                            actual_name=actual_class_name,
                            similarity_score=item.get("similarity_score", 0.0),
                        )
                    else:
                        # 向量搜索失败，回退到精确匹配
                        logger.debug(
                            "tool.query_ast_structure.class_vector_fallback",
                            message="向量搜索未找到结果，回退到精确匹配",
                            class_name=class_name,
                        )
                        raise ValueError("Vector search returned no results")
                else:
                    raise ValueError("Failed to generate embedding")
            except Exception as e:
                # 向量搜索失败，回退到精确匹配
                logger.debug(
                    "tool.query_ast_structure.class_vector_fallback",
                    message="向量搜索失败，回退到精确匹配",
                    class_name=class_name,
                    error=str(e),
                )
                
                # 精确匹配查询
                class_context = await executor.query_class_context(
                    workspace_root=workspace_root,
                    class_name=class_name,
                    include_inheritance=True,
                    include_dependencies=False,
                    include_full_context=True,
                )
                
                if class_context:
                    result["class_context"] = class_context
        
        # 如果指定了函数名，查询函数结构（内部自动使用向量搜索）
        if function_name:
            # 1. 优先使用向量搜索（支持自然语言和私有方法）
            try:
                embedding_generator = get_embedding_generator()
                query_embedding = await embedding_generator.generate_embedding(function_name)
                
                if query_embedding:
                    vector_index = get_vector_index()
                    similar_functions = await vector_index.query_similar_functions(
                        query_vector=query_embedding,
                        workspace_root=workspace_root,
                        limit=1,  # 只取最相似的一个
                        similarity_threshold=0.7,
                    )
                    
                    if similar_functions:
                        # 使用向量搜索结果
                        item = similar_functions[0]
                        props = item.get("properties", {})
                        
                        # 将绝对路径转换为相对路径（相对于workspace_root）
                        file_path_abs = props.get("file_path", "")
                        file_path_rel = file_path_abs
                        if file_path_abs and workspace_root:
                            try:
                                from pathlib import Path
                                # 标准化路径（处理Windows路径分隔符）
                                abs_path = Path(file_path_abs.replace("\\", "/")).resolve()
                                workspace_path = Path(workspace_root.replace("\\", "/")).resolve()
                                if abs_path.is_absolute() and abs_path.is_relative_to(workspace_path):
                                    file_path_rel = str(abs_path.relative_to(workspace_path)).replace("\\", "/")
                                    logger.debug(
                                        "tool.query_ast_structure.path_converted",
                                        message="路径转换成功（向量搜索）",
                                        absolute_path=file_path_abs,
                                        relative_path=file_path_rel,
                                        workspace_root=workspace_root,
                                    )
                            except (ValueError, AttributeError) as e:
                                # 如果转换失败，使用原始路径
                                logger.warning(
                                    "tool.query_ast_structure.path_conversion_failed",
                                    message="路径转换失败（向量搜索），使用原始路径",
                                    absolute_path=file_path_abs,
                                    workspace_root=workspace_root,
                                    error=str(e),
                                )
                        
                        result["function_info"] = {
                            "name": props.get("name", function_name),
                            "file_path": file_path_rel,  # 使用相对路径
                            "file_path_absolute": file_path_abs,  # 保留绝对路径作为参考
                            "start_line": props.get("start_line", 0) or 0,
                            "end_line": props.get("end_line", 0) or 0,
                            "similarity_score": item.get("similarity_score", 0.0),
                        }
                        
                        # 查询函数上下文
                        actual_function_name = props.get("name", function_name)
                        func_context = await executor.query_function_context(
                            workspace_root=workspace_root,
                            function_name=actual_function_name,
                            include_full_context=True,
                        )
                        if func_context:
                            result["function_context"] = func_context
                        
                        logger.info(
                            "tool.query_ast_structure.function_vector_search",
                            message="使用向量搜索查询函数成功",
                            query=function_name,
                            actual_name=actual_function_name,
                            similarity_score=item.get("similarity_score", 0.0),
                        )
                    else:
                        # 向量搜索失败，回退到精确匹配
                        logger.debug(
                            "tool.query_ast_structure.function_vector_fallback",
                            message="向量搜索未找到结果，回退到精确匹配",
                            function_name=function_name,
                        )
                        raise ValueError("Vector search returned no results")
                else:
                    raise ValueError("Failed to generate embedding")
            except Exception as e:
                # 向量搜索失败，回退到精确匹配
                logger.debug(
                    "tool.query_ast_structure.function_vector_fallback",
                    message="向量搜索失败，回退到精确匹配",
                    function_name=function_name,
                    error=str(e),
                )
                
                # 精确匹配查询
                func_context = await executor.query_function_context(
                    workspace_root=workspace_root,
                    function_name=function_name,
                    include_full_context=True,
                )
                
                if func_context:
                    result["function_context"] = func_context
                
                # 查询函数的行号信息（用于read_file）
                manager = executor.connection_manager
                driver = manager.get_driver()
                
                if not driver:
                    await manager.connect()
                    driver = manager.get_driver()
                
                if driver and manager._provider == "neo4j":
                    async with driver.session() as session:
                        # 支持模糊匹配：如果精确匹配失败，尝试带下划线前缀的匹配（私有方法）
                        function_name_with_underscore = f"_{function_name}"
                        function_name_with_suffix = f"{function_name}_"
                        
                        query = """
                        MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(func:Function)
                        WHERE func.name = $function_name 
                           OR func.name = $function_name_with_underscore
                           OR func.name = $function_name_with_suffix
                        RETURN func.file_path as file_path,
                               func.start_line as start_line,
                               func.end_line as end_line,
                               func.name as actual_name,
                               f.path as full_file_path
                        LIMIT 1
                        """
                        query_result = await session.run(
                            query,
                            workspace_root=workspace_root,
                            function_name=function_name,
                            function_name_with_underscore=function_name_with_underscore,
                            function_name_with_suffix=function_name_with_suffix
                        )
                        record = await query_result.single()
                        
                        if record:
                            actual_name = record.get("actual_name", function_name)
                            # 将绝对路径转换为相对路径（相对于workspace_root）
                            file_path_abs = record.get("full_file_path") or record.get("file_path", "")
                            file_path_rel = file_path_abs
                            if file_path_abs and workspace_root:
                                try:
                                    from pathlib import Path
                                    # 标准化路径（处理Windows路径分隔符）
                                    abs_path = Path(file_path_abs.replace("\\", "/")).resolve()
                                    workspace_path = Path(workspace_root.replace("\\", "/")).resolve()
                                    if abs_path.is_absolute() and abs_path.is_relative_to(workspace_path):
                                        file_path_rel = str(abs_path.relative_to(workspace_path)).replace("\\", "/")
                                        logger.debug(
                                            "tool.query_ast_structure.path_converted",
                                            message="路径转换成功",
                                            absolute_path=file_path_abs,
                                            relative_path=file_path_rel,
                                            workspace_root=workspace_root,
                                        )
                                except (ValueError, AttributeError) as e:
                                    # 如果转换失败，使用原始路径
                                    logger.warning(
                                        "tool.query_ast_structure.path_conversion_failed",
                                        message="路径转换失败，使用原始路径",
                                        absolute_path=file_path_abs,
                                        workspace_root=workspace_root,
                                        error=str(e),
                                    )
                            
                            result["function_info"] = {
                                "name": actual_name,
                                "file_path": file_path_rel,  # 使用相对路径
                                "file_path_absolute": file_path_abs,  # 保留绝对路径作为参考
                                "start_line": record.get("start_line", 0) or 0,
                                "end_line": record.get("end_line", 0) or 0,
                            }
                            logger.info(
                                "tool.query_ast_structure.function_exact_match",
                                message="精确匹配查询函数成功",
                                function_name=function_name,
                                actual_name=actual_name,
                            )
        
        return result
        
    except Exception as e:
        logger.error(
            "tool.query_ast_structure.error",
            message=f"查询AST结构失败: {str(e)}",
            workspace_root=workspace_root,
            file_path=file_path,
            class_name=class_name,
            function_name=function_name,
            exc_info=True,
        )
        return {
            "error": str(e),
            "workspace_root": workspace_root,
        }


# 工具定义（用于注册）
TOOL_DEFINITION = {
    "name": "query_ast_structure",
    "description": """
    查询代码结构工具：从图数据库中查询文件、类、函数的AST结构信息。
    
    **使用场景**：
    - ✅ **项目结构探索**：了解项目有哪些类、函数（只传workspace_root）
    - ✅ **文件结构分析**：查看特定文件包含哪些类和函数（workspace_root + file_path）
    - ✅ **类详细信息**：查看类的成员方法、属性（workspace_root + class_name）
    - ✅ **函数签名查询**：查看函数的参数、返回值（workspace_root + function_name）
    - ✅ **代码编写前准备**：在编写代码前，先了解现有代码结构
    
    **何时使用**：
    1. 用户询问"有哪些类"、"代码类有哪几个" → 只传workspace_root
    2. 用户询问"有哪些函数"、"代码函数有哪些" → 只传workspace_root
    3. 用户询问"某个文件的结构" → 传workspace_root + file_path
    4. **用户询问"某个类的作用"、"某个类的实现"、"某个类的成员"** → **必须传 workspace_root + class_name**（工具内部自动使用向量搜索，支持自然语言和私有类）
    5. **用户询问"某个函数的作用"、"某个函数的实现"、"某个函数的签名"、"某个函数的功能"** → **必须传 workspace_root + function_name**（工具内部自动使用向量搜索，支持自然语言和私有方法）
    
    **重要提示**：
    - ❌ **不要**：只传 workspace_root 来查询特定函数/类，必须传 function_name 或 class_name 参数
    - ✅ **正确做法**：用户询问特定函数时，直接传 `query_ast_structure(workspace_root=..., function_name="函数名")`
    - ✅ **工具内部自动处理**：向量搜索 → 精确匹配回退，用户无需关心细节
    
    **工具内部逻辑**：
    - 当传入 `function_name` 或 `class_name` 时，工具会自动：
      1. 将输入转换为向量嵌入
      2. 使用向量搜索查找最相似的函数/类（支持自然语言描述和私有方法/类）
      3. 如果向量搜索失败，自动回退到精确匹配（包括模糊匹配私有方法）
    - 用户无需关心向量查询细节，只需传入自然语言或函数名/类名即可
    
    **工具组合使用（智能识别相关文件和关键代码段）**：
    - 步骤1：使用 `query_ast_structure` 获取代码结构，识别相关文件
    - 步骤2：**工具会自动返回行号信息**：每个类/函数都包含 `start_line` 和 `end_line` 属性
    - 步骤3：使用 `read_file(file_path, start_line=..., end_line=...)` **只读取关键代码段，不要读取整个文件**
    - 步骤4：如果需要归纳功能清单，基于读取的关键代码段理解语义，然后归纳功能
    
    **查询特定函数时的返回格式**：
    - 当使用 `query_ast_structure(workspace_root=..., function_name="函数名")` 时：
      - 返回 `function_context`：函数的文本描述（包含文件路径、签名、调用关系等）
      - 返回 `function_info`：结构化信息，包含：
        - `file_path`：**相对路径（相对于workspace_root）**，**必须使用此路径调用 `read_file`**
        - `file_path_absolute`：绝对路径（仅作为参考，不要使用）
        - `start_line`、`end_line`：行号范围
      - **必须使用 `function_info.file_path`（相对路径）和 `function_info.start_line`、`function_info.end_line` 调用 `read_file` 读取函数代码**
    
    **关键原则**：
    - ✅ **先识别相关文件**：通过query_ast_structure找到相关文件
    - ✅ **工具返回行号**：query_ast_structure返回的每个类/函数都包含start_line和end_line，直接使用这些行号
    - ✅ **查询特定函数时**：使用返回的 `function_info.file_path`（**相对路径**）、`function_info.start_line` 和 `function_info.end_line` 调用 `read_file`
    - ✅ **必须使用相对路径**：`function_info.file_path` 是相对于workspace_root的相对路径，**必须使用此路径**，不要使用 `file_path_absolute`
    - ✅ **最后只读取关键部分**：使用返回的start_line和end_line参数调用read_file，避免读取整个文件
    - ❌ **不要**：直接读取整个文件，应该先识别相关部分，使用返回的行号范围
    - ❌ **不要**：使用 `file_path_absolute`，必须使用 `file_path`（相对路径）
    6. 代码编写前需要了解项目结构时
    
    **何时不使用**：
    - ❌ 需要查看具体代码内容时 → 使用read_file
    - ❌ 需要搜索语义相似的代码时 → 使用search_semantic
    - ❌ 需要查看代码调用关系时 → 使用query_code_relationships
    """,
    "parameters": {
        "type": "object",
        "properties": {
            "workspace_root": {
                "type": "string",
                "description": "工作区根目录路径（必需）。从提示词中的工作区上下文获取。",
            },
            "file_path": {
                "type": "string",
                "description": "文件路径（可选）。当用户询问特定文件的结构时使用。可以是相对路径或绝对路径。",
            },
            "class_name": {
                "type": "string",
                "description": "类名（可选）。当用户询问特定类的详细信息时使用。",
            },
            "function_name": {
                "type": "string",
                "description": "函数名（可选）。当用户询问特定函数的详细信息时使用。",
            },
            "include_methods": {
                "type": "boolean",
                "description": "是否包含方法（默认true）。查询类信息时是否包含方法列表。",
                "default": True,
            },
            "include_properties": {
                "type": "boolean",
                "description": "是否包含属性（默认true）。查询类信息时是否包含属性列表。",
                "default": True,
            },
        },
        "required": ["workspace_root"],
    },
    "handler": query_ast_structure,
}

