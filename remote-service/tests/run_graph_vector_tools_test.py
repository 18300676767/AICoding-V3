"""
运行图数据库和向量数据库工具测试脚本
可以单独运行此脚本进行测试
"""

import sys
from pathlib import Path

# 添加项目根目录到路径
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

import pytest


def run_tests():
    """运行测试"""
    print("=" * 60)
    print("图数据库和向量数据库工具测试")
    print("=" * 60)
    print()
    
    # 运行测试
    exit_code = pytest.main([
        "tests/test_graph_vector_tools.py",
        "-v",  # 详细输出
        "--tb=short",  # 简短的错误追踪
    ])
    
    return exit_code


if __name__ == "__main__":
    exit_code = run_tests()
    sys.exit(exit_code)

