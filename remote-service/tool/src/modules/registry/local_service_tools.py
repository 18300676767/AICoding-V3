"""
Local Service 工具代理注册
注册需要通过 Local Service 调用的工具（list_files, read_file等）
"""

from typing import Any

import httpx

from backend.src.config import get_config
from backend.src.logger import get_logger

logger = get_logger(__name__)

# Local Service 基础URL
LOCAL_SERVICE_URL = "http://localhost:3001"


async def _call_local_service_tool(tool_name: str, parameters: dict[str, Any], workspace_root: str | None = None) -> dict[str, Any]:
    """
    调用 Local Service 的工具
    
    Args:
        tool_name: 工具名称
        parameters: 工具参数
        workspace_root: 工作区根目录（可选）
        
    Returns:
        工具执行结果
    """
    try:
        # 构建请求体，包含context（workspace_root）
        request_body = {
            "tool_name": tool_name,
            "parameters": parameters,
        }
        
        # 如果有workspace_root，添加到context中
        if workspace_root:
            request_body["context"] = {
                "workspace_root": workspace_root,
            }
        
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                f"{LOCAL_SERVICE_URL}/api/v1/tools/execute",
                json=request_body
            )
            response.raise_for_status()
            result = response.json()
            # Local Service返回格式：{"success": bool, "data": Any, "error": str, "metadata": dict}
            if result.get("success"):
                return result.get("data", {})
            else:
                return {"error": result.get("error", "工具执行失败")}
    except Exception as e:
        logger.error(
            "local_service.tool.call.error",
            message=f"调用Local Service工具失败: {tool_name}",
            error=str(e),
            tool_name=tool_name,
            exc_info=True
        )
        return {"error": str(e)}


def _create_local_service_handler(tool_name: str):
    """
    创建 Local Service 工具处理函数
    
    Args:
        tool_name: 工具名称
        
    Returns:
        异步处理函数
    """
    async def handler(tool_name_for_call: str, arguments: dict[str, Any], workspace_root: str | None = None) -> dict[str, Any]:
        """工具处理函数"""
        return await _call_local_service_tool(tool_name_for_call, arguments, workspace_root)
    
    return handler


# Local Service 工具定义
LOCAL_SERVICE_TOOLS = [
    {
        "name": "list_files",
        "description": """
        列出目录中的文件（支持递归、文件模式过滤）。
        
        **⚠️ 使用限制**：
        - ❌ **禁止**：在查找功能实现时直接使用此工具遍历文件
        - ✅ **必须**：优先使用 `search_semantic` 从图数据库查询
        - ✅ **仅当**：`search_semantic` 和 `query_ast_structure` 都找不到时，才使用此工具
        
        **使用场景**：
        - ✅ **项目文件列表**：获取项目的所有文件列表（recursive=true）
        - ✅ **目录探索**：查看某个目录下有哪些文件
        - ✅ **文件查找**：查找特定类型的文件（使用pattern参数）
        - ✅ **代码编写前准备**：在编写代码前，先了解项目文件结构
        
        **何时使用**：
        1. 用户询问"有哪些文件"、"代码清单"、"项目文件情况" → recursive=true
        2. 需要查找特定类型的文件时（如*.py, *.ts）
        3. 代码编写前需要了解项目文件结构时
        4. **信息不足时，优先调用此工具获取文件列表**（但必须在 search_semantic 之后）
        
        **何时不使用**：
        - ❌ 需要查看代码结构时 → 使用query_ast_structure
        - ❌ 需要查看具体代码内容时 → 使用read_file
        - ❌ 需要搜索语义相似的代码时 → **必须优先使用**search_semantic
        
        ⚠️ **重要**：对于"查看项目的文件情况"、"代码清单"、"有哪些文件"等问题，必须设置 recursive=true！
        """,
        "parameters": {
            "type": "object",
            "properties": {
                "directory": {
                    "type": "string",
                    "description": "要列出的目录路径（相对于工作区根目录或绝对路径）。如果为空字符串，则列出工作区根目录"
                },
                "recursive": {
                    "type": "boolean",
                    "description": "是否递归列出子目录。⚠️ 重要：对于项目文件列表查询，必须设置为 true 才能列出所有文件！默认值：true（对于项目查询场景）",
                    "default": True
                },
                "pattern": {
                    "type": "string",
                    "description": "文件模式过滤（如 '*.py', '*.ts'）。可选参数",
                    "default": None
                }
            },
            "required": []
        },
        "handler": _create_local_service_handler("list_files"),
        "handler_tool_name": "list_files",
    },
    {
        "name": "read_file",
        "description": """
        读取文件内容（支持所有文件类型：代码、SQL、JSON、MD、TXT等）。
        
        **工作流位置**：
        - **第二步**：在 `search_semantic` 找到相关代码后使用
        - **必须使用**：`search_semantic` 返回的 `start_line` 和 `end_line`
        
        **使用场景**：
        - ✅ **代码分析**：查看具体代码实现、分析代码逻辑
        - ✅ **文档阅读**：读取MD、TXT等文档文件
        - ✅ **配置查看**：读取JSON、YAML等配置文件
        - ✅ **代码编写前准备**：在编写代码前，先查看相关现有代码
        - ✅ **功能归纳**：理解代码语义，归纳功能清单（必须读取代码内容才能理解功能）
        
        **何时使用**：
        1. 需要查看具体代码内容时
        2. 需要分析代码实现时
        3. 需要读取文档或配置文件时
        4. 代码编写前需要参考现有代码时
        5. **功能归纳场景**：用户询问"已实现的功能"、"功能清单"时，必须读取关键文件内容才能理解功能
        
        **工具组合使用（智能识别相关文件和关键代码段）**：
        - 步骤1：使用 `search_semantic` 语义搜索，找到与任务相关的代码段（工具自动返回行号）
        - 步骤2：**工具已返回行号**：search_semantic 的结果包含 `start_line` 和 `end_line`
        - 步骤3：使用 `read_file(file_path, start_line=..., end_line=...)` **只读取关键代码段，必须使用工具返回的行号**
        - 步骤4：基于读取的关键代码段，理解每个类/函数的作用
        - 步骤5：将相关的类/函数归纳为功能模块（如"解析器功能"、"同步功能"）
        
        **关键原则**：
        - ✅ **先识别相关文件**：通过search_semantic、query_ast_structure找到相关文件
        - ✅ **工具自动返回行号**：query_ast_structure 和 search_semantic 的结果都包含 start_line 和 end_line
        - ✅ **必须使用行号范围**：使用工具返回的 start_line 和 end_line 调用 read_file，避免读取整个文件
        - ❌ **不要**：直接读取整个文件，应该先识别相关部分，使用工具返回的行号范围
        
        **何时不使用**：
        - ❌ 需要查看代码结构时 → 使用query_ast_structure
        - ❌ 需要获取文件列表时 → 使用list_files
        - ❌ 需要搜索语义相似的代码时 → **必须优先使用**search_semantic
        """,
        "parameters": {
            "type": "object",
            "properties": {
                "file_path": {
                    "type": "string",
                    "description": "文件路径（支持绝对路径或相对路径）。相对路径：相对于工作区根目录，例如：'src/service.py' 或 'main.py'。绝对路径：完整路径，例如：'E:\\project\\src\\main.py' 或 '/home/user/project/src/main.py'。注意：绝对路径必须在工作区内，否则会报错'路径不在工作区内'。推荐使用相对路径，但如果工具返回的是绝对路径（如query_ast_structure、list_files等工具返回的file_path），也可以直接使用。"
                },
                "start_line": {
                    "type": "integer",
                    "description": "起始行号（可选，用于读取文件的一部分）",
                    "default": None
                },
                "end_line": {
                    "type": "integer",
                    "description": "结束行号（可选，用于读取文件的一部分）",
                    "default": None
                }
            },
            "required": ["file_path"]
        },
        "handler": _create_local_service_handler("read_file"),
        "handler_tool_name": "read_file",
    },
    {
        "name": "search_code",
        "description": """
        在文件中搜索代码（支持正则表达式、多文件搜索）。
        
        **使用场景**：
        - ✅ **代码模式查找**：查找特定的代码模式、函数调用
        - ✅ **关键词搜索**：在代码中搜索关键词
        - ✅ **正则表达式搜索**：使用正则表达式精确搜索
        
        **何时使用**：
        1. 需要查找特定代码模式时（如函数调用、类名等）
        2. 需要搜索关键词时
        3. 需要精确匹配时（使用正则表达式）
        
        **何时不使用**：
        - ❌ 需要语义搜索时 → 使用search_semantic（更智能）
        - ❌ 需要查看代码结构时 → 使用query_ast_structure
        - ❌ 需要查看具体代码内容时 → 使用read_file
        """,
        "parameters": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "搜索查询（支持正则表达式）"
                },
                "directory": {
                    "type": "string",
                    "description": "搜索目录（相对于工作区根目录）",
                    "default": None
                },
                "file_pattern": {
                    "type": "string",
                    "description": "文件模式过滤（如 '*.py'）",
                    "default": None
                }
            },
            "required": ["query"]
        },
        "handler": _create_local_service_handler("search_code"),
        "handler_tool_name": "search_code",
    },
    {
        "name": "apply_code_changes",
        "description": """
        应用代码变更（支持diff格式、文本变更）。
        
        **使用场景**：
        - ✅ **代码编写**：创建新文件、编写新代码
        - ✅ **代码修改**：修改现有代码、应用优化建议
        - ✅ **代码重构**：重构代码结构
        
        **何时使用**：
        1. 需要创建新文件时
        2. 需要修改现有代码时
        3. 需要应用代码优化建议时
        4. 代码编写任务的最后阶段（必须调用此工具）
        
        **何时不使用**：
        - ❌ 需要查看代码时 → 使用read_file
        - ❌ 需要分析代码时 → 使用query_ast_structure、read_file
        
        ⚠️ **重要**：代码编写任务必须调用此工具，不能只在文本中说明要写什么！
        """,
        "parameters": {
            "type": "object",
            "properties": {
                "file_path": {
                    "type": "string",
                    "description": "文件路径"
                },
                "changes": {
                    "type": "array",
                    "description": "变更列表（格式：{'type': 'replace', 'start_line': 1, 'end_line': 2, 'new_text': '...'}）"
                },
                "diff": {
                    "type": "string",
                    "description": "统一diff格式的变更（可选）",
                    "default": None
                }
            },
            "required": ["file_path", "changes"]
        },
        "handler": _create_local_service_handler("apply_code_changes"),
        "handler_tool_name": "apply_code_changes",
    },
]


def get_local_service_tools() -> list[dict]:
    """
    获取所有 Local Service 工具定义
    
    Returns:
        工具定义列表
    """
    return LOCAL_SERVICE_TOOLS

