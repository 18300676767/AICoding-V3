"""
运行所有测试脚本
包括单元测试和集成测试
"""

import sys
from pathlib import Path
from datetime import datetime

# 添加项目根目录到路径
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

import pytest


def print_test_summary(exit_code: int):
    """打印测试总结"""
    print("\n" + "=" * 60)
    if exit_code == 0:
        print("✅ 所有测试通过！")
    else:
        print(f"❌ 测试失败（退出码: {exit_code}）")
    print("=" * 60)


def run_all_tests():
    """运行所有测试"""
    print("=" * 60)
    print("Remote Service 测试套件")
    print(f"开始时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)
    print()
    
    # 运行所有测试
    exit_code = pytest.main([
        "tests/",
        "-v",  # 详细输出
        "--tb=short",  # 简短的错误追踪
        "--cov=backend",  # 代码覆盖率（如果安装了pytest-cov）
        "--cov=model",
        "--cov=tool",
        "--cov-report=term-missing",  # 显示未覆盖的行
    ])
    
    print_test_summary(exit_code)
    return exit_code


def run_graph_vector_tools_tests():
    """运行图数据库和向量数据库工具测试"""
    print("=" * 60)
    print("图数据库和向量数据库工具测试")
    print(f"开始时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)
    print()
    
    exit_code = pytest.main([
        "tests/test_graph_vector_tools.py",
        "-v",
        "--tb=short",
    ])
    
    print_test_summary(exit_code)
    return exit_code


if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="运行测试")
    parser.add_argument(
        "--graph-tools",
        action="store_true",
        help="只运行图数据库和向量数据库工具测试",
    )
    
    args = parser.parse_args()
    
    if args.graph_tools:
        exit_code = run_graph_vector_tools_tests()
    else:
        exit_code = run_all_tests()
    
    sys.exit(exit_code)

