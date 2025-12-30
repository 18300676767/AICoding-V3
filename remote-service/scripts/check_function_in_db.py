"""
直接查询Neo4j数据库，检查函数是否存在
"""
import asyncio
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from storage.graph.src.modules.connection import get_connection_manager

async def check_function(workspace_root: str, function_name: str):
    """直接查询Neo4j检查函数是否存在"""
    try:
        print("=" * 80)
        print(f"检查函数 '{function_name}' 是否存在于图数据库")
        print("=" * 80)
        print(f"📁 工作区: {workspace_root}\n")
        
        manager = get_connection_manager()
        await manager.connect()
        driver = manager.get_driver()
        
        if not driver:
            print("❌ Neo4j 驱动不可用")
            return
        
        async with driver.session() as session:
            # 查询1: 精确匹配函数名
            print("=" * 80)
            print("查询1: 精确匹配函数名")
            print("=" * 80)
            query1 = """
            MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(func:Function)
            WHERE func.name = $function_name
            RETURN func.name as name, 
                   func.file_path as file_path,
                   func.start_line as start_line,
                   func.end_line as end_line,
                   func.code_content as code_content
            LIMIT 10
            """
            result1 = await session.run(query1, workspace_root=workspace_root, function_name=function_name)
            found = False
            async for record in result1:
                found = True
                print(f"✅ 找到函数: {record['name']}")
                print(f"   文件: {record['file_path']}")
                print(f"   行号: {record.get('start_line')}-{record.get('end_line')}")
                if record.get('code_content'):
                    print(f"   代码:\n{record['code_content']}")
            if not found:
                print("❌ 未找到精确匹配的函数")
            print()
            
            # 查询2: 模糊匹配（包含函数名）
            print("=" * 80)
            print("查询2: 模糊匹配（包含函数名）")
            print("=" * 80)
            query2 = """
            MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(func:Function)
            WHERE func.name CONTAINS $function_name
            RETURN func.name as name, 
                   func.file_path as file_path,
                   func.start_line as start_line,
                   func.end_line as end_line
            LIMIT 10
            """
            result2 = await session.run(query2, workspace_root=workspace_root, function_name=function_name)
            found = False
            async for record in result2:
                found = True
                print(f"✅ 找到函数: {record['name']}")
                print(f"   文件: {record['file_path']}")
                print(f"   行号: {record.get('start_line')}-{record.get('end_line')}")
            if not found:
                print("❌ 未找到包含该名称的函数")
            print()
            
            # 查询3: 查询 service.py 文件中的所有函数
            print("=" * 80)
            print("查询3: 查询 service.py 文件中的所有函数")
            print("=" * 80)
            query3 = """
            MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(func:Function)
            WHERE f.path CONTAINS 'service.py' OR func.file_path CONTAINS 'service.py'
            RETURN func.name as name, 
                   func.file_path as file_path,
                   func.start_line as start_line,
                   func.end_line as end_line
            ORDER BY func.start_line
            LIMIT 20
            """
            result3 = await session.run(query3, workspace_root=workspace_root)
            functions = []
            async for record in result3:
                functions.append({
                    'name': record['name'],
                    'file_path': record['file_path'],
                    'start_line': record.get('start_line'),
                    'end_line': record.get('end_line'),
                })
            
            if functions:
                print(f"✅ 找到 {len(functions)} 个函数:\n")
                for func in functions:
                    marker = "✅" if func['name'] == function_name else "  "
                    print(f"{marker} {func['name']}")
                    print(f"   文件: {func['file_path']}")
                    print(f"   行号: {func.get('start_line')}-{func.get('end_line')}")
                    print()
            else:
                print("❌ 未找到 service.py 文件中的函数")
            print()
            
            # 查询4: 统计该工作区的所有函数数量
            print("=" * 80)
            print("查询4: 统计该工作区的所有函数")
            print("=" * 80)
            query4 = """
            MATCH (f:File {workspace: $workspace_root})-[:CONTAINS]->(func:Function)
            RETURN count(func) as total_functions
            """
            result4 = await session.run(query4, workspace_root=workspace_root)
            async for record in result4:
                print(f"✅ 工作区共有 {record['total_functions']} 个函数")
            print()
            
    except Exception as e:
        print(f"❌ 查询失败: {str(e)}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    workspace = sys.argv[1] if len(sys.argv) > 1 else "e:\\qoderTest\\test"
    function_name = sys.argv[2] if len(sys.argv) > 2 else "_count_nodes_from_dict"
    asyncio.run(check_function(workspace, function_name))

