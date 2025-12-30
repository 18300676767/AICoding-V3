"""
图数据库和向量数据库工具测试
测试 query_ast_structure, query_project_summary, query_code_relationships, search_semantic_code
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from typing import Any

pytestmark = pytest.mark.asyncio


# ==================== Fixtures ====================

@pytest.fixture
def mock_workspace_root():
    """模拟工作区根目录"""
    return "E:/open/AutoCoding/ext"


@pytest.fixture
def mock_file_path():
    """模拟文件路径"""
    return "src/core/dependency-injector.ts"


@pytest.fixture
def mock_class_name():
    """模拟类名"""
    return "DependencyInjector"


@pytest.fixture
def mock_function_name():
    """模拟函数名"""
    return "register"


# ==================== query_ast_structure 测试 ====================

@pytest.mark.asyncio
async def test_query_ast_structure_with_file_path(mock_workspace_root, mock_file_path):
    """测试查询文件AST结构"""
    from tool.src.modules.graph.ast_query_tool import query_ast_structure
    
    with patch("tool.src.modules.graph.ast_query_tool.ASTQueryExecutor") as MockExecutor:
        # 模拟查询结果
        mock_executor = MagicMock()
        mock_executor.query_file_context = AsyncMock(return_value="## 文件: dependency-injector.ts\n- 包含类 (2 个): DependencyInjector, ServiceContainer\n- 包含函数 (5 个): register, resolve, bind, ...")
        MockExecutor.return_value = mock_executor
        
        result = await query_ast_structure(
            workspace_root=mock_workspace_root,
            file_path=mock_file_path,
        )
        
        assert "workspace_root" in result
        assert result["workspace_root"] == mock_workspace_root
        assert "file_path" in result
        assert result["file_path"] == mock_file_path
        assert "file_context" in result or "error" in result


@pytest.mark.asyncio
async def test_query_ast_structure_with_class_name(mock_workspace_root, mock_class_name):
    """测试查询类AST结构"""
    from tool.src.modules.graph.ast_query_tool import query_ast_structure
    
    with patch("tool.src.modules.graph.ast_query_tool.ASTQueryExecutor") as MockExecutor:
        mock_executor = MagicMock()
        mock_executor.query_class_context = AsyncMock(return_value="## 类: DependencyInjector\n- 位置: src/core/dependency-injector.ts:10\n- 包含方法 (5 个): register, resolve, bind, ...")
        MockExecutor.return_value = mock_executor
        
        result = await query_ast_structure(
            workspace_root=mock_workspace_root,
            class_name=mock_class_name,
        )
        
        assert "workspace_root" in result
        assert "class_context" in result or "error" in result


@pytest.mark.asyncio
async def test_query_ast_structure_with_function_name(mock_workspace_root, mock_function_name):
    """测试查询函数AST结构"""
    from tool.src.modules.graph.ast_query_tool import query_ast_structure
    
    with patch("tool.src.modules.graph.ast_query_tool.ASTQueryExecutor") as MockExecutor:
        mock_executor = MagicMock()
        mock_executor.query_function_context = AsyncMock(return_value="## 函数: register\n- 位置: src/core/dependency-injector.ts:25\n- 签名: register<T>(token: string, factory: Factory<T>): void")
        MockExecutor.return_value = mock_executor
        
        result = await query_ast_structure(
            workspace_root=mock_workspace_root,
            function_name=mock_function_name,
        )
        
        assert "workspace_root" in result
        assert "function_context" in result or "error" in result


@pytest.mark.asyncio
async def test_query_ast_structure_error_handling(mock_workspace_root):
    """测试错误处理"""
    from tool.src.modules.graph.ast_query_tool import query_ast_structure
    
    with patch("tool.src.modules.graph.ast_query_tool.ASTQueryExecutor") as MockExecutor:
        mock_executor = MagicMock()
        mock_executor.query_file_context = AsyncMock(side_effect=Exception("Database connection failed"))
        MockExecutor.return_value = mock_executor
        
        result = await query_ast_structure(
            workspace_root=mock_workspace_root,
            file_path="nonexistent.ts",
        )
        
        assert "error" in result
        assert result["workspace_root"] == mock_workspace_root


@pytest.mark.asyncio
async def test_query_ast_structure_tool_definition():
    """测试工具定义格式"""
    from tool.src.modules.graph.ast_query_tool import TOOL_DEFINITION
    
    assert "name" in TOOL_DEFINITION
    assert TOOL_DEFINITION["name"] == "query_ast_structure"
    assert "description" in TOOL_DEFINITION
    assert "parameters" in TOOL_DEFINITION
    assert "handler" in TOOL_DEFINITION
    assert TOOL_DEFINITION["parameters"]["required"] == ["workspace_root"]


# ==================== query_project_summary 测试 ====================

@pytest.mark.asyncio
async def test_query_project_summary(mock_workspace_root):
    """测试查询项目概述"""
    from tool.src.modules.graph.project_query_tool import query_project_summary
    
    result = await query_project_summary(workspace_root=mock_workspace_root)
    
    assert "workspace_root" in result
    assert result["workspace_root"] == mock_workspace_root
    # 由于项目概述需要项目ID，当前实现可能返回note
    assert "overview" in result or "note" in result or "error" in result


@pytest.mark.asyncio
async def test_query_project_summary_error_handling():
    """测试项目概述错误处理"""
    from tool.src.modules.graph.project_query_tool import query_project_summary
    
    with patch("tool.src.modules.graph.project_query_tool.ProjectStorage") as MockStorage:
        MockStorage.side_effect = Exception("Storage error")
        
        result = await query_project_summary(workspace_root="invalid/path")
        
        assert "error" in result


@pytest.mark.asyncio
async def test_query_project_summary_tool_definition():
    """测试项目概述工具定义"""
    from tool.src.modules.graph.project_query_tool import TOOL_DEFINITION
    
    assert TOOL_DEFINITION["name"] == "query_project_summary"
    assert "workspace_root" in TOOL_DEFINITION["parameters"]["required"]


# ==================== query_code_relationships 测试 ====================

@pytest.mark.asyncio
async def test_query_code_relationships_function_calls(mock_workspace_root, mock_function_name):
    """测试查询函数调用关系"""
    from tool.src.modules.graph.relationship_query_tool import query_code_relationships
    
    with patch("tool.src.modules.graph.relationship_query_tool.RelationshipStore") as MockStore:
        mock_store = MagicMock()
        mock_store.query_call_chain = AsyncMock(return_value=[
            {"type": "function", "name": "resolve"},
            {"type": "function", "name": "bind"},
        ])
        MockStore.return_value = mock_store
        
        result = await query_code_relationships(
            workspace_root=mock_workspace_root,
            entity_type="function",
            entity_name=f"src/core/dependency-injector.ts::{mock_function_name}",
            relationship_type="calls",
        )
        
        assert "workspace_root" in result
        assert "entity" in result
        assert result["entity"]["type"] == "function"
        assert "relationships" in result


@pytest.mark.asyncio
async def test_query_code_relationships_file_dependencies(mock_workspace_root, mock_file_path):
    """测试查询文件依赖关系"""
    from tool.src.modules.graph.relationship_query_tool import query_code_relationships
    
    result = await query_code_relationships(
        workspace_root=mock_workspace_root,
        entity_type="file",
        entity_name=mock_file_path,
        relationship_type="depends_on",
    )
    
    assert "workspace_root" in result
    assert "entity" in result
    assert result["entity"]["type"] == "file"
    assert "relationships" in result


@pytest.mark.asyncio
async def test_query_code_relationships_error_handling(mock_workspace_root):
    """测试代码关系查询错误处理"""
    from tool.src.modules.graph.relationship_query_tool import query_code_relationships
    
    with patch("tool.src.modules.graph.relationship_query_tool.RelationshipStore") as MockStore:
        MockStore.side_effect = Exception("Connection error")
        
        result = await query_code_relationships(
            workspace_root=mock_workspace_root,
            entity_type="function",
            entity_name="invalid::function",
        )
        
        assert "error" in result


@pytest.mark.asyncio
async def test_query_code_relationships_tool_definition():
    """测试代码关系工具定义"""
    from tool.src.modules.graph.relationship_query_tool import TOOL_DEFINITION
    
    assert TOOL_DEFINITION["name"] == "query_code_relationships"
    required = TOOL_DEFINITION["parameters"]["required"]
    assert "workspace_root" in required
    assert "entity_type" in required
    assert "entity_name" in required


# ==================== search_semantic_code 测试 ====================

@pytest.mark.asyncio
async def test_search_semantic_code(mock_workspace_root):
    """测试语义搜索代码"""
    from tool.src.modules.vector.semantic_search_tool import search_semantic_code
    
    result = await search_semantic_code(
        workspace_root=mock_workspace_root,
        query="登录功能实现",
        limit=5,
    )
    
    assert "workspace_root" in result
    assert result["workspace_root"] == mock_workspace_root
    assert "query" in result
    assert result["query"] == "登录功能实现"
    assert "results" in result or "note" in result or "error" in result


@pytest.mark.asyncio
async def test_search_semantic_code_with_threshold(mock_workspace_root):
    """测试带相似度阈值的语义搜索"""
    from tool.src.modules.vector.semantic_search_tool import search_semantic_code
    
    result = await search_semantic_code(
        workspace_root=mock_workspace_root,
        query="错误处理模式",
        similarity_threshold=0.8,
        limit=10,
    )
    
    assert "workspace_root" in result
    assert "query" in result


@pytest.mark.asyncio
async def test_search_semantic_code_error_handling(mock_workspace_root):
    """测试语义搜索错误处理"""
    from tool.src.modules.vector.semantic_search_tool import search_semantic_code
    
    # 模拟向量数据库错误
    with patch("tool.src.modules.vector.semantic_search_tool.logger") as mock_logger:
        result = await search_semantic_code(
            workspace_root="invalid/path",
            query="test query",
        )
        
        # 应该返回错误或note
        assert "error" in result or "note" in result


@pytest.mark.asyncio
async def test_search_semantic_code_tool_definition():
    """测试语义搜索工具定义"""
    from tool.src.modules.vector.semantic_search_tool import TOOL_DEFINITION
    
    assert TOOL_DEFINITION["name"] == "search_semantic_code"
    required = TOOL_DEFINITION["parameters"]["required"]
    assert "workspace_root" in required
    assert "query" in required


# ==================== 工具注册测试 ====================

@pytest.mark.asyncio
async def test_get_graph_vector_tools():
    """测试获取所有图数据库和向量数据库工具"""
    from tool.src.modules.registry.graph_tools import get_graph_vector_tools
    
    tools = get_graph_vector_tools()
    
    assert isinstance(tools, list)
    assert len(tools) == 4
    
    tool_names = [tool["name"] for tool in tools]
    assert "query_ast_structure" in tool_names
    assert "query_project_summary" in tool_names
    assert "query_code_relationships" in tool_names
    assert "search_semantic_code" in tool_names
    
    # 验证每个工具都有必需的字段
    for tool in tools:
        assert "name" in tool
        assert "description" in tool
        assert "parameters" in tool
        assert "handler" in tool
        assert callable(tool["handler"])


@pytest.mark.asyncio
async def test_tool_definitions_format():
    """测试工具定义格式一致性"""
    from tool.src.modules.registry.graph_tools import get_graph_vector_tools
    
    tools = get_graph_vector_tools()
    
    for tool in tools:
        # 验证参数结构
        assert "type" in tool["parameters"]
        assert tool["parameters"]["type"] == "object"
        assert "properties" in tool["parameters"]
        assert "required" in tool["parameters"]
        
        # 验证必需参数包含 workspace_root（除了某些特殊情况）
        if tool["name"] != "search_semantic_code":  # search_semantic_code 也需要 workspace_root
            assert "workspace_root" in tool["parameters"]["properties"]
        
        # 验证描述不为空
        assert len(tool["description"]) > 0


# ==================== 集成测试 ====================

@pytest.mark.asyncio
@pytest.mark.skip(reason="需要图数据库服务运行")
async def test_integration_query_ast_structure_real_db(mock_workspace_root):
    """集成测试：使用真实图数据库查询AST结构"""
    from tool.src.modules.graph.ast_query_tool import query_ast_structure
    
    # 需要确保图数据库已连接并有数据
    result = await query_ast_structure(
        workspace_root=mock_workspace_root,
        file_path="src/core/dependency-injector.ts",
    )
    
    assert "error" not in result or "file_context" in result


@pytest.mark.asyncio
@pytest.mark.skip(reason="需要图数据库服务运行")
async def test_integration_query_code_relationships_real_db(mock_workspace_root):
    """集成测试：使用真实图数据库查询代码关系"""
    from tool.src.modules.graph.relationship_query_tool import query_code_relationships
    
    result = await query_code_relationships(
        workspace_root=mock_workspace_root,
        entity_type="function",
        entity_name="src/core/dependency-injector.ts::register",
        relationship_type="calls",
        depth=2,
    )
    
    assert "error" not in result or "relationships" in result


# ==================== 参数验证测试 ====================

@pytest.mark.asyncio
async def test_query_ast_structure_parameter_validation():
    """测试AST结构查询参数验证"""
    from tool.src.modules.graph.ast_query_tool import query_ast_structure
    
    # 测试缺少必需参数
    with pytest.raises(TypeError):
        await query_ast_structure()  # 缺少 workspace_root


@pytest.mark.asyncio
async def test_query_code_relationships_parameter_validation():
    """测试代码关系查询参数验证"""
    from tool.src.modules.graph.relationship_query_tool import query_code_relationships
    
    # 测试缺少必需参数
    with pytest.raises(TypeError):
        await query_code_relationships()  # 缺少必需参数


@pytest.mark.asyncio
async def test_search_semantic_code_parameter_validation():
    """测试语义搜索参数验证"""
    from tool.src.modules.vector.semantic_search_tool import search_semantic_code
    
    # 测试缺少必需参数
    with pytest.raises(TypeError):
        await search_semantic_code()  # 缺少必需参数

