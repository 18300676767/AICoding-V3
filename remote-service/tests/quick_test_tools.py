"""
快速测试脚本
快速验证图数据库和向量数据库工具的基本功能
"""

import asyncio
import sys
from pathlib import Path

# 添加项目根目录到路径
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))


async def test_tool_registration():
    """测试工具注册"""
    print("=" * 60)
    print("测试工具注册")
    print("=" * 60)
    
    try:
        from tool.src.modules.registry.graph_tools import get_graph_vector_tools
        
        tools = get_graph_vector_tools()
        print(f"✅ 成功获取 {len(tools)} 个工具")
        
        for tool in tools:
            print(f"  - {tool['name']}: {tool['description'][:50]}...")
        
        return True
    except Exception as e:
        print(f"❌ 工具注册失败: {e}")
        return False


async def test_tool_definitions():
    """测试工具定义格式"""
    print("\n" + "=" * 60)
    print("测试工具定义格式")
    print("=" * 60)
    
    try:
        from tool.src.modules.registry.graph_tools import get_graph_vector_tools
        
        tools = get_graph_vector_tools()
        all_valid = True
        
        for tool in tools:
            name = tool.get("name", "unknown")
            
            # 检查必需字段
            required_fields = ["name", "description", "parameters", "handler"]
            for field in required_fields:
                if field not in tool:
                    print(f"❌ {name}: 缺少字段 '{field}'")
                    all_valid = False
            
            # 检查参数结构
            if "parameters" in tool:
                params = tool["parameters"]
                if "type" not in params or params["type"] != "object":
                    print(f"❌ {name}: 参数类型不正确")
                    all_valid = False
                if "properties" not in params:
                    print(f"❌ {name}: 缺少参数属性定义")
                    all_valid = False
                if "required" not in params:
                    print(f"❌ {name}: 缺少必需参数列表")
                    all_valid = False
            
            # 检查handler是否可调用
            if "handler" in tool and not callable(tool["handler"]):
                print(f"❌ {name}: handler 不可调用")
                all_valid = False
            
            if all_valid:
                print(f"✅ {name}: 工具定义格式正确")
        
        return all_valid
    except Exception as e:
        print(f"❌ 工具定义测试失败: {e}")
        return False


async def test_tool_imports():
    """测试工具导入"""
    print("\n" + "=" * 60)
    print("测试工具导入")
    print("=" * 60)
    
    tools_to_test = [
        ("tool.src.modules.graph.ast_query_tool", "query_ast_structure"),
        ("tool.src.modules.graph.project_query_tool", "query_project_summary"),
        ("tool.src.modules.graph.relationship_query_tool", "query_code_relationships"),
        ("tool.src.modules.vector.semantic_search_tool", "search_semantic_code"),
    ]
    
    all_imported = True
    for module_path, func_name in tools_to_test:
        try:
            module = __import__(module_path, fromlist=[func_name])
            func = getattr(module, func_name)
            if callable(func):
                print(f"✅ {func_name}: 导入成功")
            else:
                print(f"❌ {func_name}: 不是可调用对象")
                all_imported = False
        except ImportError as e:
            print(f"❌ {func_name}: 导入失败 - {e}")
            all_imported = False
        except AttributeError as e:
            print(f"❌ {func_name}: 函数不存在 - {e}")
            all_imported = False
    
    return all_imported


async def main():
    """主测试函数"""
    print("\n" + "=" * 60)
    print("图数据库和向量数据库工具 - 快速测试")
    print("=" * 60 + "\n")
    
    results = []
    
    # 测试工具导入
    results.append(await test_tool_imports())
    
    # 测试工具注册
    results.append(await test_tool_registration())
    
    # 测试工具定义
    results.append(await test_tool_definitions())
    
    # 总结
    print("\n" + "=" * 60)
    print("测试总结")
    print("=" * 60)
    
    passed = sum(results)
    total = len(results)
    
    if passed == total:
        print(f"✅ 所有测试通过 ({passed}/{total})")
        return 0
    else:
        print(f"❌ 部分测试失败 ({passed}/{total})")
        return 1


if __name__ == "__main__":
    exit_code = asyncio.run(main())
    sys.exit(exit_code)

