"""
语义搜索代码工具
基于 Neo4j 向量索引进行语义搜索，查找相似代码
"""

from typing import Any

from backend.src.logger import get_logger
from storage.graph.src.modules.embedding import get_embedding_generator
from storage.graph.src.modules.vector_index import get_vector_index

logger = get_logger(__name__)


async def search_semantic_code(
    workspace_root: str,
    query: str,
    limit: int = 10,
    similarity_threshold: float = 0.7,
) -> dict[str, Any]:
    """
    语义搜索代码
    
    Args:
        workspace_root: 工作区根目录
        query: 搜索查询（自然语言描述）
        limit: 返回结果数量限制（默认10）
        similarity_threshold: 相似度阈值（默认0.7）
        
    Returns:
        搜索结果
    """
    try:
        # 1. 生成查询向量嵌入
        embedding_generator = get_embedding_generator()
        query_embedding = await embedding_generator.generate_embedding(query)
        
        if not query_embedding:
            return {
                "workspace_root": workspace_root,
                "query": query,
                "results": [],
                "error": "无法生成查询向量嵌入",
            }
        
        # 2. 使用 Neo4j 向量索引查询相似函数（包含图关系）
        vector_index = get_vector_index()
        similar_functions = await vector_index.query_similar_with_relationships(
            query_vector=query_embedding,
            workspace_root=workspace_root,
            limit=limit,
            similarity_threshold=similarity_threshold,
            include_relationships=True,  # 包含调用关系
        )
        
        # 3. 格式化结果
        results = []
        for item in similar_functions:
            props = item.get("properties", {})
            result = {
                "function_name": props.get("name", ""),
                "file_path": props.get("file_path", ""),
                "start_line": props.get("start_line", 0),
                "end_line": props.get("end_line", 0),
                "similarity_score": item.get("similarity_score", 0.0),
                "code_content": props.get("code_content"),  # 包含代码块内容
            }
            
            # 添加调用关系信息
            if "calls" in item:
                result["calls"] = item["calls"]
            if "called_by" in item:
                result["called_by"] = item["called_by"]
            
            results.append(result)
        
        logger.info(
            "tool.search_semantic_code.success",
            message="语义搜索成功",
            workspace_root=workspace_root,
            query=query,
            result_count=len(results),
        )
        
        return {
            "workspace_root": workspace_root,
            "query": query,
            "results": results,
            "total": len(results),
        }
        
    except Exception as e:
        logger.error(
            "tool.search_semantic_code.error",
            message=f"语义搜索失败: {str(e)}",
            workspace_root=workspace_root,
            query=query,
            exc_info=True,
        )
        return {
            "error": str(e),
            "workspace_root": workspace_root,
            "query": query,
        }


# 工具定义（用于注册）
TOOL_DEFINITION = {
    "name": "search_semantic_code",
    "description": """
    语义搜索代码工具（已废弃，推荐使用 query_ast_structure 或 search_semantic）。
    
    **注意**：此工具已废弃，推荐使用以下工具：
    - **查询特定函数/类**：使用 `query_ast_structure(workspace_root=..., function_name="函数名")` 或 `query_ast_structure(workspace_root=..., class_name="类名")`
    - **语义搜索相关代码**：使用 `search_semantic(query="自然语言描述", node_type="function|class|file")`
    
    **何时不使用此工具**：
    - ❌ 用户询问特定函数名时 → 使用 `query_ast_structure(function_name="函数名")`
    - ❌ 用户询问特定类名时 → 使用 `query_ast_structure(class_name="类名")`
    - ❌ 需要查询函数/类/文件时 → 使用 `search_semantic`（功能更全面）
    """,
    "parameters": {
        "type": "object",
        "properties": {
            "workspace_root": {
                "type": "string",
                "description": "工作区根目录路径（必需）",
            },
            "query": {
                "type": "string",
                "description": "搜索查询（自然语言描述，必需），例如：'登录功能实现'、'错误处理模式'等",
            },
            "limit": {
                "type": "integer",
                "description": "返回结果数量限制（默认10）",
                "default": 10,
            },
            "similarity_threshold": {
                "type": "number",
                "description": "相似度阈值（默认0.7，范围0-1）",
                "default": 0.7,
            },
        },
        "required": ["workspace_root", "query"],
    },
    "handler": search_semantic_code,
}

