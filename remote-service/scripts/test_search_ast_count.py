"""
测试从图数据库查询"从字典统计 AST 节点数量"功能
"""
import asyncio
import sys
import os

# 添加项目路径
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from tool.src.modules.vector.search_semantic_tool import search_semantic
from tool.src.modules.graph.ast_query_tool import query_ast_structure
from backend.src.logger import get_logger

logger = get_logger(__name__)


async def test_search_ast_count(workspace_root: str = "e:\\qoderTest\\test"):
    """测试搜索AST节点统计功能"""
    try:
        print("=" * 80)
        print("测试从图数据库查询：'从字典统计 AST 节点数量'")
        print("=" * 80)
        print(f"📁 工作区: {workspace_root}\n")
        
        # 测试1: 语义搜索"从字典统计 AST 节点数量"
        print("=" * 80)
        print("测试1: 语义搜索 '从字典统计 AST 节点数量' (node_type='all')")
        print("=" * 80)
        result1 = await search_semantic(
            workspace_root=workspace_root,
            query="从字典统计 AST 节点数量",
            node_type="all",
            limit=10,
            similarity_threshold=0.5,
        )
        
        print(f"查询: '从字典统计 AST 节点数量'")
        print(f"结果数量: {result1.get('total', 0)}")
        if result1.get('error'):
            print(f"❌ 错误: {result1['error']}")
        else:
            results = result1.get('results', [])
            if results:
                print(f"✅ 找到 {len(results)} 个相关结果:\n")
                for i, item in enumerate(results, 1):
                    print(f"  {i}. [{item.get('node_type', 'unknown')}] {item.get('name', 'N/A')}")
                    print(f"     文件: {item.get('file_path', 'N/A')}")
                    print(f"     相似度: {item.get('similarity_score', 0.0):.4f}")
                    if item.get('start_line'):
                        print(f"     行号: {item.get('start_line')}-{item.get('end_line')}")
                    if item.get('code_content'):
                        code_preview = item['code_content'][:300] + "..." if len(item['code_content']) > 300 else item['code_content']
                        print(f"     代码预览: {code_preview}")
                    print()
            else:
                print("❌ 未找到相关结果")
        print()
        
        # 测试2: 搜索"统计节点数量"
        print("=" * 80)
        print("测试2: 语义搜索 '统计节点数量' (node_type='function')")
        print("=" * 80)
        result2 = await search_semantic(
            workspace_root=workspace_root,
            query="统计节点数量",
            node_type="function",
            limit=10,
            similarity_threshold=0.5,
        )
        
        print(f"查询: '统计节点数量' (仅函数)")
        print(f"结果数量: {result2.get('total', 0)}")
        if result2.get('error'):
            print(f"❌ 错误: {result2['error']}")
        else:
            results = result2.get('results', [])
            if results:
                print(f"✅ 找到 {len(results)} 个函数:\n")
                for i, item in enumerate(results, 1):
                    print(f"  {i}. {item.get('name', 'N/A')}")
                    print(f"     文件: {item.get('file_path', 'N/A')}")
                    print(f"     相似度: {item.get('similarity_score', 0.0):.4f}")
                    if item.get('start_line'):
                        print(f"     行号: {item.get('start_line')}-{item.get('end_line')}")
                    print()
            else:
                print("❌ 未找到相关函数")
        print()
        
        # 测试3: 搜索"AST节点统计"
        print("=" * 80)
        print("测试3: 语义搜索 'AST节点统计' (node_type='all')")
        print("=" * 80)
        result3 = await search_semantic(
            workspace_root=workspace_root,
            query="AST节点统计",
            node_type="all",
            limit=10,
            similarity_threshold=0.5,
        )
        
        print(f"查询: 'AST节点统计'")
        print(f"结果数量: {result3.get('total', 0)}")
        if result3.get('error'):
            print(f"❌ 错误: {result3['error']}")
        else:
            results = result3.get('results', [])
            if results:
                print(f"✅ 找到 {len(results)} 个相关结果:\n")
                for i, item in enumerate(results, 1):
                    print(f"  {i}. [{item.get('node_type', 'unknown')}] {item.get('name', 'N/A')}")
                    print(f"     文件: {item.get('file_path', 'N/A')}")
                    print(f"     相似度: {item.get('similarity_score', 0.0):.4f}")
                    print()
            else:
                print("❌ 未找到相关结果")
        print()
        
        # 测试4: 使用 query_ast_structure 查询所有函数，看是否有统计相关的函数
        print("=" * 80)
        print("测试4: 使用 query_ast_structure 查询所有函数")
        print("=" * 80)
        result4 = await query_ast_structure(
            workspace_root=workspace_root,
        )
        
        print(f"查询: 所有函数列表")
        functions = result4.get('functions', [])
        if functions:
            print(f"✅ 找到 {len(functions)} 个函数")
            # 查找包含"统计"、"count"、"节点"等关键词的函数
            keywords = ["统计", "count", "节点", "node", "dict", "字典"]
            matching_functions = []
            for func in functions:
                func_name = func.get('name', '').lower()
                for keyword in keywords:
                    if keyword.lower() in func_name:
                        matching_functions.append(func)
                        break
            
            if matching_functions:
                print(f"\n✅ 找到 {len(matching_functions)} 个可能相关的函数:\n")
                for i, func in enumerate(matching_functions, 1):
                    print(f"  {i}. {func.get('name', 'N/A')}")
                    print(f"     文件: {func.get('file_path', 'N/A')}")
                    if func.get('start_line'):
                        print(f"     行号: {func.get('start_line')}-{func.get('end_line')}")
                    print()
            else:
                print("\n❌ 未找到包含关键词的函数")
        else:
            print("❌ 未找到函数")
        print()
        
        # 总结
        print("=" * 80)
        print("测试总结")
        print("=" * 80)
        total_results = (
            result1.get('total', 0) + 
            result2.get('total', 0) + 
            result3.get('total', 0)
        )
        print(f"语义搜索总共找到 {total_results} 个相关结果")
        
        if total_results == 0 and not matching_functions:
            print("\n⚠️  未找到'从字典统计 AST 节点数量'功能")
            print("可能的原因:")
            print("  1. 该功能尚未实现")
            print("  2. 函数名称不包含相关关键词")
            print("  3. 代码语义与查询不匹配")
        else:
            print("\n✅ 找到可能相关的代码实现")
            print("建议:")
            print("  1. 查看返回的函数代码，确认是否为所需功能")
            print("  2. 如果相似度较低，可能需要调整查询关键词")
        
    except Exception as e:
        print(f"❌ 测试失败: {str(e)}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    workspace = sys.argv[1] if len(sys.argv) > 1 else "e:\\qoderTest\\test"
    asyncio.run(test_search_ast_count(workspace))

