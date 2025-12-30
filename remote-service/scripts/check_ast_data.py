"""
直接查询Neo4j数据库，检查AST数据是否存储
"""
import asyncio
import sys
import os

# 添加项目路径
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from storage.graph.src.modules.connection import get_connection_manager
from backend.src.logger import get_logger

logger = get_logger(__name__)


async def check_ast_data(workspace_root: str = "e:\\qoderTest\\test"):
    """检查AST数据是否存储"""
    try:
        manager = get_connection_manager()
        await manager.connect()
        driver = manager.get_driver()
        
        if not driver:
            print("❌ 无法连接到Neo4j数据库")
            return
        
        print(f"✅ 已连接到Neo4j数据库")
        print(f"📁 检查工作区: {workspace_root}\n")
        
        async with driver.session() as session:
            # 1. 检查文件节点
            print("=" * 60)
            print("1. 检查文件节点")
            print("=" * 60)
            file_query = """
            MATCH (f:File {workspace: $workspace_root})
            RETURN f.path as file_path, 
                   f.relative_path as relative_path,
                   f.workspace as workspace
            ORDER BY f.path
            """
            result = await session.run(file_query, workspace_root=workspace_root)
            files = [record async for record in result]
            
            if files:
                print(f"✅ 找到 {len(files)} 个文件节点:")
                for file in files:
                    print(f"   - {file['file_path']}")
            else:
                print(f"❌ 未找到文件节点（workspace: {workspace_root}）")
                # 尝试查询所有文件
                all_files_query = "MATCH (f:File) RETURN f.path as path, f.workspace as workspace LIMIT 10"
                all_result = await session.run(all_files_query)
                all_files = [record async for record in all_result]
                if all_files:
                    print(f"\n   数据库中的文件节点（前10个）:")
                    for f in all_files:
                        print(f"   - {f['path']} (workspace: {f['workspace']})")
            print()
            
            # 2. 检查类节点
            print("=" * 60)
            print("2. 检查类节点 (Class)")
            print("=" * 60)
            class_query = """
            MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(cls:Class)
            RETURN cls.name as class_name,
                   cls.file_path as file_path,
                   cls.start_line as start_line,
                   f.path as file_path_full
            ORDER BY f.path, cls.name
            LIMIT 20
            """
            result = await session.run(class_query, workspace_root=workspace_root)
            classes = [record async for record in result]
            
            if classes:
                print(f"✅ 找到 {len(classes)} 个类节点:")
                for cls in classes:
                    print(f"   - {cls['class_name']} (文件: {cls['file_path_full']}, 行: {cls['start_line']})")
            else:
                print(f"❌ 未找到类节点")
                # 检查是否有Class类型的节点（不通过File关系）
                all_class_query = "MATCH (cls:Class) RETURN cls.name as name, cls.file_path as path LIMIT 10"
                all_result = await session.run(all_class_query)
                all_classes = [record async for record in all_result]
                if all_classes:
                    print(f"\n   数据库中的类节点（前10个）:")
                    for cls in all_classes:
                        print(f"   - {cls['name']} (文件: {cls['path']})")
            print()
            
            # 3. 检查函数节点
            print("=" * 60)
            print("3. 检查函数节点 (Function)")
            print("=" * 60)
            function_query = """
            MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(func:Function)
            RETURN func.name as function_name,
                   func.file_path as file_path,
                   func.start_line as start_line,
                   f.path as file_path_full
            ORDER BY f.path, func.name
            LIMIT 20
            """
            result = await session.run(function_query, workspace_root=workspace_root)
            functions = [record async for record in result]
            
            if functions:
                print(f"✅ 找到 {len(functions)} 个函数节点:")
                for func in functions:
                    print(f"   - {func['function_name']} (文件: {func['file_path_full']}, 行: {func['start_line']})")
            else:
                print(f"❌ 未找到函数节点")
                # 检查是否有Function类型的节点（不通过File关系）
                all_func_query = "MATCH (func:Function) RETURN func.name as name, func.file_path as path LIMIT 10"
                all_result = await session.run(all_func_query)
                all_functions = [record async for record in all_result]
                if all_functions:
                    print(f"\n   数据库中的函数节点（前10个）:")
                    for func in all_functions:
                        print(f"   - {func['name']} (文件: {func['path']})")
            print()
            
            # 4. 检查特定文件 calculator.py
            print("=" * 60)
            print("4. 检查 calculator.py 文件的结构")
            print("=" * 60)
            calculator_query = """
            MATCH (f:File)
            WHERE toLower(f.workspace) = toLower($workspace_root)
               AND (toLower(f.path) ENDS WITH 'calculator.py'
                    OR toLower(f.relative_path) ENDS WITH 'calculator.py')
            OPTIONAL MATCH (f)-[:CONTAINS]->(cls:Class)
            OPTIONAL MATCH (f)-[:CONTAINS]->(func:Function)
            RETURN f.path as file_path,
                   f.workspace as workspace,
                   collect(DISTINCT cls.name) as classes,
                   collect(DISTINCT func.name) as functions
            """
            result = await session.run(calculator_query, workspace_root=workspace_root)
            calculator = await result.single()
            
            if calculator:
                print(f"✅ 找到 calculator.py:")
                print(f"   文件路径: {calculator['file_path']}")
                print(f"   工作区: {calculator['workspace']}")
                print(f"   类: {calculator['classes'] if calculator['classes'] else '无'}")
                print(f"   函数: {calculator['functions'] if calculator['functions'] else '无'}")
            else:
                print(f"❌ 未找到 calculator.py 文件")
            print()
            
            # 5. 检查所有节点类型
            print("=" * 60)
            print("5. 检查所有节点类型统计")
            print("=" * 60)
            node_types_query = """
            MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(n)
            RETURN labels(n)[0] as node_type, count(n) as count
            ORDER BY count DESC
            """
            result = await session.run(node_types_query, workspace_root=workspace_root)
            node_types = [record async for record in result]
            
            if node_types:
                print(f"✅ 节点类型统计:")
                for nt in node_types:
                    print(f"   - {nt['node_type']}: {nt['count']} 个")
            else:
                print(f"❌ 未找到任何AST节点")
            print()
            
            # 6. 检查关系类型
            print("=" * 60)
            print("6. 检查关系类型统计")
            print("=" * 60)
            rel_types_query = """
            MATCH (f:File {workspace: $workspace_root})-[r]->()
            RETURN type(r) as rel_type, count(r) as count
            ORDER BY count DESC
            """
            result = await session.run(rel_types_query, workspace_root=workspace_root)
            rel_types = [record async for record in result]
            
            if rel_types:
                print(f"✅ 关系类型统计:")
                for rt in rel_types:
                    print(f"   - {rt['rel_type']}: {rt['count']} 个")
            else:
                print(f"❌ 未找到任何关系")
            print()
            
    except Exception as e:
        print(f"❌ 查询失败: {str(e)}")
        import traceback
        traceback.print_exc()
    finally:
        if driver:
            await driver.close()


if __name__ == "__main__":
    workspace = sys.argv[1] if len(sys.argv) > 1 else "e:\\qoderTest\\test"
    asyncio.run(check_ast_data(workspace))

