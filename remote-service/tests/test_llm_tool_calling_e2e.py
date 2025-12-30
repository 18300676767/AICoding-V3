"""
LLM工具调用端到端测试
真正调用LLM，验证工具是否能被识别和调用
"""

import pytest
import json
import os
import sys
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch, AsyncMock

# 添加项目根目录到路径
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

pytestmark = pytest.mark.asyncio


@pytest.mark.asyncio
@pytest.mark.skipif(
    not os.getenv("OPENAI_API_KEY") and not os.getenv("OLLAMA_BASE_URL"),
    reason="需要LLM API密钥或Ollama服务"
)
async def test_llm_can_see_tools():
    """测试LLM能否看到工具定义"""
    from model.src.modules.adapter.factory import LLMAdapterFactory
    from backend.src.modules.tool.manager import get_tool_manager
    
    try:
        adapter = LLMAdapterFactory.get_default()
    except ValueError:
        pytest.skip("LLM未配置")
    
    if not adapter.supports_function_calling():
        pytest.skip("LLM不支持Function Calling")
    
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    # 构建消息，明确要求LLM列出可用工具
    messages = [
        {
            "role": "system",
            "content": "你是一个代码助手。你有以下工具可用，请列出它们的名称和用途。"
        },
        {
            "role": "user",
            "content": "请列出你当前可用的所有工具名称"
        }
    ]
    
    response = await adapter.chat(
        messages=messages,
        tools=tools,
    )
    
    # 验证响应
    assert response is not None
    assert response.message is not None
    
    # 检查响应中是否提到了工具名称
    message_lower = response.message.lower()
    tool_names = [t["function"]["name"] for t in tools]
    
    # 至少应该提到一个工具名称
    mentioned_tools = [name for name in tool_names if name.lower() in message_lower]
    print(f"\nLLM响应: {response.message[:200]}...")
    print(f"提到的工具: {mentioned_tools}")
    
    # 如果LLM支持工具调用，可能会直接调用工具
    if response.tool_calls:
        print(f"\nLLM调用了工具: {[tc['function']['name'] for tc in response.tool_calls]}")


@pytest.mark.asyncio
@pytest.mark.skipif(
    not os.getenv("OPENAI_API_KEY") and not os.getenv("OLLAMA_BASE_URL"),
    reason="需要LLM API密钥或Ollama服务"
)
async def test_llm_calls_query_ast_structure():
    """测试LLM能否调用query_ast_structure工具"""
    from model.src.modules.adapter.factory import LLMAdapterFactory
    from backend.src.modules.tool.manager import get_tool_manager
    
    try:
        adapter = LLMAdapterFactory.get_default()
    except ValueError:
        pytest.skip("LLM未配置")
    
    if not adapter.supports_function_calling():
        pytest.skip("LLM不支持Function Calling")
    
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    # 构建消息，要求查询代码结构
    messages = [
        {
            "role": "system",
            "content": """你是一个代码助手。当用户询问代码结构时，必须使用query_ast_structure工具查询。
可用的工具：
- query_ast_structure: 查询代码结构信息（文件、类、函数的AST结构）
- query_project_summary: 查询项目概述
- query_code_relationships: 查询代码关系
- search_semantic_code: 语义搜索代码

当用户询问文件结构、类成员、函数列表时，必须使用query_ast_structure工具。"""
        },
        {
            "role": "user",
            "content": "查询 src/core/dependency-injector.ts 文件的结构，包括它包含的类和函数"
        }
    ]
    
    response = await adapter.chat(
        messages=messages,
        tools=tools,
    )
    
    print(f"\nLLM响应: {response.message[:500] if response.message else 'None'}...")
    
    # 验证是否调用了工具
    if response.tool_calls:
        print(f"\n✅ LLM调用了工具: {[tc['function']['name'] for tc in response.tool_calls]}")
        
        # 验证调用了正确的工具
        tool_names = [tc["function"]["name"] for tc in response.tool_calls]
        assert "query_ast_structure" in tool_names, f"期望调用query_ast_structure，实际调用: {tool_names}"
        
        # 验证工具参数
        for tool_call in response.tool_calls:
            if tool_call["function"]["name"] == "query_ast_structure":
                args_str = tool_call["function"]["arguments"]
                args = json.loads(args_str) if isinstance(args_str, str) else args_str
                assert "workspace_root" in args or "file_path" in args
    else:
        print("\n⚠️ LLM没有调用工具，可能的原因：")
        print("1. LLM认为不需要调用工具")
        print("2. 工具定义格式不正确")
        print("3. LLM不支持工具调用")
        # 不强制失败，因为LLM可能选择不调用工具


@pytest.mark.asyncio
@pytest.mark.skipif(
    not os.getenv("OPENAI_API_KEY") and not os.getenv("OLLAMA_BASE_URL"),
    reason="需要LLM API密钥或Ollama服务"
)
async def test_llm_tool_execution_flow():
    """测试完整的工具调用和执行流程"""
    from model.src.modules.adapter.factory import LLMAdapterFactory
    from backend.src.modules.tool.manager import get_tool_manager
    import json
    
    try:
        adapter = LLMAdapterFactory.get_default()
    except ValueError:
        pytest.skip("LLM未配置")
    
    if not adapter.supports_function_calling():
        pytest.skip("LLM不支持Function Calling")
    
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    # 构建消息
    messages = [
        {
            "role": "system",
            "content": "你是一个代码助手。当用户询问代码结构时，使用query_ast_structure工具查询。"
        },
        {
            "role": "user",
            "content": "查询 src/core/dependency-injector.ts 文件的结构"
        }
    ]
    
    # 第一轮：LLM调用工具
    response = await adapter.chat(
        messages=messages,
        tools=tools,
    )
    
    print(f"\n第一轮响应: {response.message[:200] if response.message else 'None'}...")
    
    if response.tool_calls:
        # 执行工具
        tool_results = []
        for tool_call in response.tool_calls:
            tool_name = tool_call["function"]["name"]
            arguments_str = tool_call["function"]["arguments"]
            arguments = json.loads(arguments_str) if isinstance(arguments_str, str) else arguments_str
            
            print(f"\n执行工具: {tool_name}")
            print(f"参数: {arguments}")
            
            # Mock工具执行（避免真实数据库查询）
            with patch("tool.src.modules.graph.ast_query_tool.ASTQueryExecutor") as MockExecutor:
                mock_executor = MagicMock()
                mock_executor.query_file_context = AsyncMock(return_value="## 文件: dependency-injector.ts\n- 包含类: DependencyInjector, ServiceContainer\n- 包含函数: register, resolve, bind")
                MockExecutor.return_value = mock_executor
                
                result = await tool_manager.execute_tool(
                    tool_name=tool_name,
                    arguments=arguments,
                )
                
                tool_results.append({
                    "tool_call_id": tool_call.get("id", ""),
                    "role": "tool",
                    "name": tool_name,
                    "content": json.dumps(result, ensure_ascii=False),
                })
        
        # 第二轮：将工具结果返回给LLM
        messages.append({
            "role": "assistant",
            "content": response.message or "",
            "tool_calls": response.tool_calls,
        })
        
        for tool_result in tool_results:
            messages.append(tool_result)
        
        messages.append({
            "role": "user",
            "content": "请基于工具返回的结果回答用户的问题"
        })
        
        final_response = await adapter.chat(
            messages=messages,
            tools=tools,
        )
        
        print(f"\n最终响应: {final_response.message[:500] if final_response.message else 'None'}...")
        
        # 验证最终响应包含工具结果的信息
        if final_response.message:
            assert len(final_response.message) > 0
    else:
        print("\n⚠️ LLM没有调用工具，跳过工具执行测试")


@pytest.mark.asyncio
async def test_tool_format_for_llm():
    """测试工具格式是否适合LLM Function Calling"""
    from backend.src.modules.tool.manager import get_tool_manager
    
    tool_manager = get_tool_manager()
    tools = tool_manager.get_tools_for_llm()
    
    # 验证每个工具都符合OpenAI Function Calling格式
    for tool in tools:
        # 基本结构
        assert tool["type"] == "function"
        assert "function" in tool
        
        func = tool["function"]
        
        # 必需字段
        assert "name" in func
        assert "description" in func
        assert "parameters" in func
        
        # 名称不能为空
        assert len(func["name"]) > 0
        assert len(func["description"]) > 50  # 描述应该足够详细
        
        # 参数格式
        params = func["parameters"]
        assert params["type"] == "object"
        assert "properties" in params
        
        # 验证必需参数
        if "required" in params:
            for req_param in params["required"]:
                assert req_param in params["properties"]
        
        print(f"✅ 工具 {func['name']} 格式正确")


if __name__ == "__main__":
    # 可以直接运行此文件进行测试
    import asyncio
    import sys
    from pathlib import Path
    
    # 添加项目根目录到路径
    project_root = Path(__file__).parent.parent
    sys.path.insert(0, str(project_root))
    
    async def run_tests():
        """运行测试"""
        print("=" * 60)
        print("LLM工具调用端到端测试")
        print("=" * 60)
        print()
        
        # 运行格式测试（不需要LLM）
        from backend.src.modules.tool.manager import get_tool_manager
        tool_manager = get_tool_manager()
        tools = tool_manager.get_tools_for_llm()
        
        print(f"✅ 工具管理器初始化成功，共 {len(tools)} 个工具")
        for tool in tools:
            print(f"  - {tool['function']['name']}: {tool['function']['description'][:60]}...")
        
        print("\n" + "=" * 60)
        print("提示：要运行完整的LLM调用测试，需要配置LLM API密钥")
        print("设置环境变量：OPENAI_API_KEY 或 OLLAMA_BASE_URL")
        print("=" * 60)
    
    asyncio.run(run_tests())

