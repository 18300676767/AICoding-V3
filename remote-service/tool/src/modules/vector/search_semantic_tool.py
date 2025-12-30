"""
通用语义搜索工具
基于 Neo4j 向量索引进行语义搜索，支持查询 Function、Class、File 所有节点类型
"""

from typing import Any, Literal, Optional

from backend.src.logger import get_logger
from storage.graph.src.modules.embedding import get_embedding_generator
from storage.graph.src.modules.vector_index import get_vector_index
from storage.graph.src.modules.connection import get_connection_manager

logger = get_logger(__name__)

# 支持的节点类型
NodeType = Literal["function", "class", "file", "all"]


async def search_semantic(
    workspace_root: str,
    query: str,
    node_type: NodeType = "all",
    limit: int = 10,
    similarity_threshold: float = 0.7,
    include_relationships: bool = True,
) -> dict[str, Any]:
    """
    通用语义搜索
    
    根据用户输入的信息片段（自然语言描述），在向量图数据库中搜索语义相似的代码实体。
    支持查询 Function（函数）、Class（类）、File（文件）三种节点类型。
    
    Args:
        workspace_root: 工作区根目录
        query: 搜索查询（自然语言描述），例如："登录功能实现"、"错误处理模式"、"用户认证类"、"配置文件"等
        node_type: 节点类型，可选值：
            - "function": 仅查询函数
            - "class": 仅查询类
            - "file": 仅查询文件
            - "all": 查询所有类型（默认）
        limit: 返回结果数量限制（默认10）
        similarity_threshold: 相似度阈值（默认0.7，范围0-1）
        include_relationships: 是否包含图关系信息（默认true）
        
    Returns:
        搜索结果，包含：
        - results: 搜索结果列表，每个结果包含：
            - node_type: 节点类型（function/class/file）
            - name: 节点名称
            - file_path: 文件路径
            - similarity_score: 相似度分数
            - code_content: 代码内容（如果可用）
            - relationships: 图关系信息（如果 include_relationships=true）
    """
    try:
        # 0. 确保图数据库连接已建立
        connection_manager = get_connection_manager()
        if not connection_manager.get_driver():
            await connection_manager.connect()
        
        # 1. 生成查询向量嵌入
        embedding_generator = get_embedding_generator()
        query_embedding = await embedding_generator.generate_embedding(query)
        
        if not query_embedding:
            return {
                "workspace_root": workspace_root,
                "query": query,
                "node_type": node_type,
                "results": [],
                "error": "无法生成查询向量嵌入",
            }
        
        # 2. 根据节点类型查询
        vector_index = get_vector_index()
        all_results = []
        
        if node_type in ("function", "all"):
            # 查询函数
            if include_relationships:
                similar_functions = await vector_index.query_similar_with_relationships(
                    query_vector=query_embedding,
                    workspace_root=workspace_root,
                    limit=limit,
                    similarity_threshold=similarity_threshold,
                    include_relationships=True,
                )
            else:
                similar_functions = await vector_index.query_similar_functions(
                    query_vector=query_embedding,
                    workspace_root=workspace_root,
                    limit=limit,
                    similarity_threshold=similarity_threshold,
                )
            
            for item in similar_functions:
                props = item.get("properties", {})
                result = {
                    "node_type": "function",
                    "name": props.get("name", ""),
                    "file_path": props.get("file_path", ""),
                    "start_line": props.get("start_line", 0),
                    "end_line": props.get("end_line", 0),
                    "similarity_score": item.get("similarity_score", 0.0),
                    "code_content": props.get("code_content"),
                }
                
                # 添加调用关系信息
                if include_relationships:
                    if "calls" in item:
                        result["calls"] = item["calls"]
                    if "called_by" in item:
                        result["called_by"] = item["called_by"]
                
                all_results.append(result)
        
        if node_type in ("class", "all"):
            # 查询类
            similar_classes = await vector_index.query_similar_classes(
                query_vector=query_embedding,
                workspace_root=workspace_root,
                limit=limit,
                similarity_threshold=similarity_threshold,
            )
            
            for item in similar_classes:
                props = item.get("properties", {})
                result = {
                    "node_type": "class",
                    "name": props.get("name", ""),
                    "file_path": props.get("file_path", ""),
                    "start_line": props.get("start_line", 0),
                    "end_line": props.get("end_line", 0),
                    "similarity_score": item.get("similarity_score", 0.0),
                    "code_content": props.get("code_content"),
                }
                
                # 如果包含关系，可以添加继承关系、包含的方法等
                if include_relationships:
                    # TODO: 可以扩展添加类的继承关系、包含的方法等信息
                    pass
                
                all_results.append(result)
        
        if node_type in ("file", "all"):
            # 查询文件
            similar_files = await vector_index.query_similar_files(
                query_vector=query_embedding,
                workspace_root=workspace_root,
                limit=limit,
                similarity_threshold=similarity_threshold,
            )
            
            for item in similar_files:
                props = item.get("properties", {})
                result = {
                    "node_type": "file",
                    "name": props.get("name", "") or props.get("path", ""),
                    "file_path": props.get("path", "") or props.get("file_path", ""),
                    "similarity_score": item.get("similarity_score", 0.0),
                }
                
                all_results.append(result)
        
        # 3. 按相似度排序（如果查询了多种类型）
        if node_type == "all":
            all_results.sort(key=lambda x: x.get("similarity_score", 0.0), reverse=True)
            # 只返回前 limit 个结果
            all_results = all_results[:limit]
        
        logger.info(
            "tool.search_semantic.success",
            message="通用语义搜索成功",
            workspace_root=workspace_root,
            query=query,
            node_type=node_type,
            result_count=len(all_results),
        )
        
        return {
            "workspace_root": workspace_root,
            "query": query,
            "node_type": node_type,
            "results": all_results,
            "total": len(all_results),
        }
        
    except Exception as e:
        logger.error(
            "tool.search_semantic.error",
            message=f"通用语义搜索失败: {str(e)}",
            workspace_root=workspace_root,
            query=query,
            node_type=node_type,
            exc_info=True,
        )
        return {
            "error": str(e),
            "workspace_root": workspace_root,
            "query": query,
            "node_type": node_type,
        }


# 工具定义（用于注册）
TOOL_DEFINITION = {
    "name": "search_semantic",
    "description": """
    **🚨 优先级最高**：在查找代码时，必须优先使用此工具，禁止直接遍历文件。
    
    通用语义搜索工具：根据用户输入的信息片段（自然语言描述），在向量图数据库中搜索语义相似的代码实体。
    
    **工作流位置**：
    1. 用户询问功能实现 → **第一步**：使用 `search_semantic` 搜索（必须优先）
    2. 找到相关代码 → **第二步**：使用 `read_file` 查看代码片段（使用工具返回的行号）
    3. 没找到 → **第三步**：使用 `query_ast_structure` 查询代码结构
    4. 仍然没找到 → **第四步**：判断为新功能
    
    **核心能力**：
    - 支持查询 Function（函数）、Class（类）、File（文件）三种节点类型
    - 基于向量相似度搜索，理解语义而非仅关键词匹配
    - 返回相似代码片段及其图关系信息（调用关系、继承关系等）
    - **自动返回行号信息**：每个结果都包含 `start_line` 和 `end_line`，可直接用于 `read_file` 工具
    
    **何时使用（推理方式）**：
    1. **用户提到功能描述但不知道具体位置**：
       - 例如："登录功能在哪里"、"错误处理是怎么实现的"
       - → **必须优先使用** `search_semantic` 搜索相关函数或类
    
    2. **用户询问相似实现**：
       - 例如："有没有类似的用户认证实现"、"其他文件是怎么处理配置的"
       - → **必须优先使用** `search_semantic` 查找语义相似的代码
    
    3. **用户提到概念但不知道代码位置**：
       - 例如："数据库连接"、"API路由"、"中间件"
       - → **必须优先使用** `search_semantic` 搜索相关类或文件
    
    4. **代码分析场景**：
       - 分析某个功能时，先搜索相关实现
       - 优化代码时，查找相似模式进行参考
    
    **参数选择**：
    - `node_type="function"`: 明确要查找函数时使用
    - `node_type="class"`: 明确要查找类时使用
    - `node_type="file"`: 明确要查找文件时使用
    - `node_type="all"`: 不确定类型时使用（默认），会搜索所有类型并按相似度排序
    - `similarity_threshold`: 默认0.7，如果找不到结果可以降低到0.5
    
    **⚠️ 重要**：
    - 如果返回空结果，不要立即遍历文件，先尝试调整查询词或降低 `similarity_threshold`（如0.5）
    - 如果仍然没找到，再使用 `query_ast_structure` 查询代码结构
    - 只有在确认图数据库中确实没有相关代码时，才判断为新功能
    """,
    "parameters": {
        "type": "object",
        "properties": {
            "workspace_root": {
                "type": "string",
                "description": "工作区根目录路径（必需）。从提示词中的工作区上下文获取。",
            },
            "query": {
                "type": "string",
                "description": "搜索查询（自然语言描述，必需）。例如：'登录功能实现'、'错误处理模式'、'用户认证类'、'配置文件'、'数据库连接'等。",
            },
            "node_type": {
                "type": "string",
                "enum": ["function", "class", "file", "all"],
                "description": "节点类型（可选，默认'all'）。指定要查询的节点类型：'function'（函数）、'class'（类）、'file'（文件）、'all'（所有类型）。如果不确定类型，使用'all'。",
                "default": "all",
            },
            "limit": {
                "type": "integer",
                "description": "返回结果数量限制（默认10）",
                "default": 10,
            },
            "similarity_threshold": {
                "type": "number",
                "description": "相似度阈值（默认0.7，范围0-1）。值越高，要求相似度越高。",
                "default": 0.7,
            },
            "include_relationships": {
                "type": "boolean",
                "description": "是否包含图关系信息（默认true）。如果为true，会返回调用关系、继承关系等图关系信息。",
                "default": True,
            },
        },
        "required": ["workspace_root", "query"],
    },
    "handler": search_semantic,
}

