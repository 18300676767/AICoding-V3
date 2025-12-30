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
from storage.graph.src.modules.connection import get_connection_manager

async def test_search_count_nodes(workspace_root: str = "e:\\qoderTest\\test"):
    """测试搜索_count_nodes_from_dict函数"""
    try:
        print("=" * 80)
        print("测试从图数据库查询：'从字典统计 AST 节点数量'")
        print("=" * 80)
        print(f"📁 工作区: {workspace_root}\n")
        
        # 确保 Neo4j 连接
        manager = get_connection_manager()
        await manager.connect()
        
        # 测试1: 精确查询函数名
        print("=" * 80)
        print("测试1: 精确查询函数 '_count_nodes_from_dict'")
        print("=" * 80)
        result1 = await query_ast_structure(
            workspace_root=workspace_root,
            function_name="_count_nodes_from_dict",
        )
        
        if result1.get('function_info'):
            func_info = result1['function_info']
            print(f"✅ 找到函数: {func_info.get('name')}")
            print(f"   文件: {func_info.get('file_path')}")
            print(f"   绝对路径: {func_info.get('file_path_absolute')}")
            print(f"   行号: {func_info.get('start_line')}-{func_info.get('end_line')}")
            if func_info.get('code_content'):
                print(f"   代码:\n{func_info['code_content']}")
        else:
            print("❌ 未找到函数")
        print()
        
        # 测试2: 语义搜索
        print("=" * 80)
        print("测试2: 语义搜索 '从字典统计 AST 节点数量'")
        print("=" * 80)
        result2 = await search_semantic(
            workspace_root=workspace_root,
            query="从字典统计 AST 节点数量",
            node_type="function",
            limit=5,
            similarity_threshold=0.5,
        )
        
        print(f"查询: '从字典统计 AST 节点数量' (仅函数)")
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
                    # 检查是否是我们要找的函数
                    if item.get('name') == '_count_nodes_from_dict':
                        print(f"     ✅ 这就是我们要找的函数！")
                        if item.get('code_content'):
                            print(f"     代码:\n{item['code_content']}")
                    print()
            else:
                print("❌ 未找到相关函数")
        print()
        
        # 测试3: 搜索包含"count"和"dict"的函数
        print("=" * 80)
        print("测试3: 语义搜索 'count nodes from dict'")
        print("=" * 80)
        result3 = await search_semantic(
            workspace_root=workspace_root,
            query="count nodes from dict",
            node_type="function",
            limit=5,
            similarity_threshold=0.5,
        )
        
        print(f"查询: 'count nodes from dict' (仅函数)")
        print(f"结果数量: {result3.get('total', 0)}")
        if result3.get('error'):
            print(f"❌ 错误: {result3['error']}")
        else:
            results = result3.get('results', [])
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
        
        # 测试4: 查询 service.py 文件中的所有函数
        print("=" * 80)
        print("测试4: 查询 service.py 文件中的所有函数")
        print("=" * 80)
        result4 = await query_ast_structure(
            workspace_root=workspace_root,
            file_path="src/service.py",
        )
        
        if result4.get('functions'):
            functions = result4['functions']
            print(f"✅ 找到 {len(functions)} 个函数:\n")
            for i, func in enumerate(functions, 1):
                print(f"  {i}. {func.get('name', 'N/A')}")
                if func.get('name') == '_count_nodes_from_dict':
                    print(f"     ✅ 这就是我们要找的函数！")
                    print(f"     行号: {func.get('start_line')}-{func.get('end_line')}")
                    if func.get('code_content'):
                        print(f"     代码:\n{func['code_content']}")
                print()
        else:
            print("❌ 未找到函数")
        print()
        
        # 总结
        print("=" * 80)
        print("测试总结")
        print("=" * 80)
        
        found_exact = bool(result1.get('function_info'))
        found_semantic = any(
            item.get('name') == '_count_nodes_from_dict' 
            for item in result2.get('results', [])
        )
        found_in_file = any(
            func.get('name') == '_count_nodes_from_dict'
            for func in result4.get('functions', [])
        )
        
        if found_exact or found_semantic or found_in_file:
            print("✅ 成功从图数据库查询到 '从字典统计 AST 节点数量' 功能")
            print(f"   - 精确查询: {'✅' if found_exact else '❌'}")
            print(f"   - 语义搜索: {'✅' if found_semantic else '❌'}")
            print(f"   - 文件查询: {'✅' if found_in_file else '❌'}")
            print("\n函数位置:")
            print("  文件: e:\\qoderTest\\test\\src\\service.py")
            print("  函数: _count_nodes_from_dict")
            print("  行号: 194-199")
            print("\n函数代码:")
            print("  def _count_nodes_from_dict(self, node_dict: Dict[str, Any]) -> int:")
            print("      \"\"\"从字典统计 AST 节点数量\"\"\"")
            print("      count = 1")
            print("      for child in node_dict.get(\"children\", []):")
            print("          count += self._count_nodes_from_dict(child)")
            print("      return count")
        else:
            print("❌ 未从图数据库查询到该功能")
            print("可能的原因:")
            print("  1. 图数据库中还没有该工作区的数据")
            print("  2. 需要先运行 AST 解析和上传到图数据库")
            print("  3. 向量索引可能未创建或未更新")
        
    except Exception as e:
        print(f"❌ 测试失败: {str(e)}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    workspace = sys.argv[1] if len(sys.argv) > 1 else "e:\\qoderTest\\test"
    asyncio.run(test_search_count_nodes(workspace))

