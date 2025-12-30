"""
查询代码关系工具
查询函数调用关系、文件依赖关系、影响范围
"""

from typing import Any, Literal, Optional

from backend.src.logger import get_logger
from storage.graph.src.modules.relationship import RelationshipStore

logger = get_logger(__name__)


async def query_code_relationships(
    workspace_root: str,
    entity_type: Literal["file", "class", "function"],
    entity_name: str,
    relationship_type: Optional[Literal["calls", "depends_on", "accessed_by"]] = None,
    depth: int = 3,
) -> dict[str, Any]:
    """
    查询代码关系
    
    Args:
        workspace_root: 工作区根目录
        entity_type: 实体类型（file/class/function）
        entity_name: 实体名称
        relationship_type: 关系类型（可选）
        depth: 查询深度（默认3）
        
    Returns:
        代码关系信息
    """
    try:
        relationship_store = RelationshipStore()
        
        result = {
            "workspace_root": workspace_root,
            "entity": {
                "type": entity_type,
                "name": entity_name,
            },
            "relationships": [],
        }
        
        # 根据实体类型查询关系
        if entity_type == "function":
            # 查询函数调用链
            if relationship_type == "calls" or relationship_type is None:
                # 提取文件路径和函数名
                # 假设 entity_name 格式为 "file_path::function_name" 或只是 "function_name"
                if "::" in entity_name:
                    file_path, func_name = entity_name.split("::", 1)
                else:
                    # 需要从 workspace_root 查找函数所在文件
                    file_path = None
                    func_name = entity_name
                
                if file_path:
                    call_chain = await relationship_store.query_call_chain(
                        file_path=file_path,
                        function_name=func_name,
                        depth=depth,
                    )
                    
                    if call_chain:
                        result["relationships"].extend([
                            {
                                "type": "calls",
                                "target": {
                                    "type": "function",
                                    "name": str(rel),
                                },
                                "direction": "outgoing",
                            }
                            for rel in call_chain[:10]  # 限制数量
                        ])
        
        elif entity_type == "file":
            # 查询文件依赖关系
            if relationship_type == "depends_on" or relationship_type is None:
                # 这里需要实现文件依赖查询
                # 暂时返回空
                pass
        
        return result
        
    except Exception as e:
        logger.error(
            "tool.query_code_relationships.error",
            message=f"查询代码关系失败: {str(e)}",
            workspace_root=workspace_root,
            entity_type=entity_type,
            entity_name=entity_name,
            exc_info=True,
        )
        return {
            "error": str(e),
            "workspace_root": workspace_root,
            "entity": {
                "type": entity_type,
                "name": entity_name,
            },
        }


# 工具定义（用于注册）
TOOL_DEFINITION = {
    "name": "query_code_relationships",
    "description": """
    查询代码关系工具：查询函数调用关系、文件依赖关系、影响范围等。
    
    **使用场景**：
    - ✅ **调用链分析**：查看函数被哪些函数调用，调用了哪些函数
    - ✅ **影响范围分析**：分析修改某个函数会影响哪些其他代码
    - ✅ **依赖关系分析**：查看文件之间的依赖关系
    - ✅ **代码重构前准备**：在重构代码前，先了解代码的调用关系
    
    **何时使用**：
    1. 用户询问"某个函数被哪里调用"、"调用关系是什么"
    2. 代码分析时需要了解调用链
    3. 代码重构前需要分析影响范围
    4. 需要了解代码依赖关系时
    
    **何时不使用**：
    - ❌ 需要查看代码结构时 → 使用query_ast_structure
    - ❌ 需要查看具体代码内容时 → 使用read_file
    - ❌ 需要搜索语义相似的代码时 → 使用search_semantic
    """,
    "parameters": {
        "type": "object",
        "properties": {
            "workspace_root": {
                "type": "string",
                "description": "工作区根目录路径（必需）",
            },
            "entity_type": {
                "type": "string",
                "enum": ["file", "class", "function"],
                "description": "实体类型（必需）",
            },
            "entity_name": {
                "type": "string",
                "description": "实体名称（必需），对于函数可以是 'file_path::function_name' 格式",
            },
            "relationship_type": {
                "type": "string",
                "enum": ["calls", "depends_on", "accessed_by"],
                "description": "关系类型（可选），如果不提供则查询所有关系",
            },
            "depth": {
                "type": "integer",
                "description": "查询深度（默认3）",
                "default": 3,
            },
        },
        "required": ["workspace_root", "entity_type", "entity_name"],
    },
    "handler": query_code_relationships,
}

