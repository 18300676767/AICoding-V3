"""
测试从图数据库查询登录相关实现
测试 search_semantic 工具是否能检索到登录相关的代码
"""
import asyncio
import sys
import os

# 添加项目路径
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from tool.src.modules.vector.search_semantic_tool import search_semantic
from backend.src.logger import get_logger

logger = get_logger(__name__)


async def test_search_login(workspace_root: str = "e:\\qoderTest\\test"):
    """测试搜索登录相关实现"""
    try:
        print("=" * 80)
        print("测试从图数据库查询登录相关实现")
        print("=" * 80)
        print(f"📁 工作区: {workspace_root}\n")
        
        # 测试1: 搜索登录功能（所有类型）
        print("=" * 80)
        print("测试1: 搜索 '登录功能' (node_type='all')")
        print("=" * 80)
        result1 = await search_semantic(
            workspace_root=workspace_root,
            query="登录功能",
            node_type="all",
            limit=10,
            similarity_threshold=0.5,  # 降低阈值以获取更多结果
        )
        
        print(f"查询: '登录功能'")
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
                        code_preview = item['code_content'][:200] + "..." if len(item['code_content']) > 200 else item['code_content']
                        print(f"     代码预览: {code_preview}")
                    print()
            else:
                print("❌ 未找到相关结果")
        print()
        
        # 测试2: 搜索登录功能（仅函数）
        print("=" * 80)
        print("测试2: 搜索 '登录功能' (node_type='function')")
        print("=" * 80)
        result2 = await search_semantic(
            workspace_root=workspace_root,
            query="登录功能",
            node_type="function",
            limit=10,
            similarity_threshold=0.5,
        )
        
        print(f"查询: '登录功能' (仅函数)")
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
                    print()
            else:
                print("❌ 未找到相关函数")
        print()
        
        # 测试3: 搜索用户认证（所有类型）
        print("=" * 80)
        print("测试3: 搜索 '用户认证' (node_type='all')")
        print("=" * 80)
        result3 = await search_semantic(
            workspace_root=workspace_root,
            query="用户认证",
            node_type="all",
            limit=10,
            similarity_threshold=0.5,
        )
        
        print(f"查询: '用户认证'")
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
        
        # 测试4: 搜索登录类（仅类）
        print("=" * 80)
        print("测试4: 搜索 '登录' (node_type='class')")
        print("=" * 80)
        result4 = await search_semantic(
            workspace_root=workspace_root,
            query="登录",
            node_type="class",
            limit=10,
            similarity_threshold=0.5,
        )
        
        print(f"查询: '登录' (仅类)")
        print(f"结果数量: {result4.get('total', 0)}")
        if result4.get('error'):
            print(f"❌ 错误: {result4['error']}")
        else:
            results = result4.get('results', [])
            if results:
                print(f"✅ 找到 {len(results)} 个类:\n")
                for i, item in enumerate(results, 1):
                    print(f"  {i}. {item.get('name', 'N/A')}")
                    print(f"     文件: {item.get('file_path', 'N/A')}")
                    print(f"     相似度: {item.get('similarity_score', 0.0):.4f}")
                    print()
            else:
                print("❌ 未找到相关类")
        print()
        
        # 测试5: 检查是否有 login.py 文件
        print("=" * 80)
        print("测试5: 搜索 'login.py' 文件")
        print("=" * 80)
        result5 = await search_semantic(
            workspace_root=workspace_root,
            query="login.py",
            node_type="file",
            limit=10,
            similarity_threshold=0.3,  # 文件搜索降低阈值
        )
        
        print(f"查询: 'login.py' (仅文件)")
        print(f"结果数量: {result5.get('total', 0)}")
        if result5.get('error'):
            print(f"❌ 错误: {result5['error']}")
        else:
            results = result5.get('results', [])
            if results:
                print(f"✅ 找到 {len(results)} 个文件:\n")
                for i, item in enumerate(results, 1):
                    print(f"  {i}. {item.get('name', 'N/A')}")
                    print(f"     路径: {item.get('file_path', 'N/A')}")
                    print(f"     相似度: {item.get('similarity_score', 0.0):.4f}")
                    print()
            else:
                print("❌ 未找到 login.py 文件")
        print()
        
        # 总结
        print("=" * 80)
        print("测试总结")
        print("=" * 80)
        total_results = (
            result1.get('total', 0) + 
            result2.get('total', 0) + 
            result3.get('total', 0) + 
            result4.get('total', 0) + 
            result5.get('total', 0)
        )
        print(f"总共找到 {total_results} 个相关结果")
        
        if total_results == 0:
            print("\n⚠️  未找到任何登录相关的代码")
            print("可能的原因:")
            print("  1. 图数据库中还没有该工作区的数据")
            print("  2. 需要先运行 AST 解析和上传到图数据库")
            print("  3. 向量索引可能未创建或未更新")
            print("\n建议:")
            print("  1. 检查工作区路径是否正确")
            print("  2. 运行 AST 解析: python local-service/src/api/routes/ast.py 或使用 API")
            print("  3. 检查向量索引是否已创建")
        else:
            print("\n✅ 成功从图数据库检索到登录相关的代码实现")
        
    except Exception as e:
        print(f"❌ 测试失败: {str(e)}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    workspace = sys.argv[1] if len(sys.argv) > 1 else "e:\\qoderTest\\test"
    asyncio.run(test_search_login(workspace))

