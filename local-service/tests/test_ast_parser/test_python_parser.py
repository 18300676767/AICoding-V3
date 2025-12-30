"""
Python AST 解析器测试
"""

import pytest

from src.modules.ast_parser.python_parser import PythonASTParser


def test_parse_content_success():
    """测试成功解析代码内容"""
    parser = PythonASTParser()
    
    content = """
class TestClass:
    def test_method(self):
        return "test"

def test_function():
    return "function"
"""
    
    root_node = parser.parse_content(content)
    
    assert root_node is not None
    assert root_node.node_type == "Module"
    assert len(root_node.children) > 0


def test_parse_content_syntax_error():
    """测试语法错误"""
    parser = PythonASTParser()
    
    content = """
class TestClass:
    def test_method(self):
        return  # 缺少返回值
    invalid syntax here
"""
    
    root_node = parser.parse_content(content)
    
    # 应该返回 None 或处理错误
    assert root_node is None or root_node.node_type == "Module"


def test_parse_file(sample_python_file):
    """测试解析文件"""
    parser = PythonASTParser()
    
    root_node = parser.parse_file(sample_python_file)
    
    assert root_node is not None
    assert root_node.node_type == "Module"
    
    # 检查是否有类和方法
    classes = [child for child in root_node.children if child.node_type == "Class"]
    assert len(classes) > 0


def test_extract_relationships():
    """测试提取关系"""
    parser = PythonASTParser()
    
    content = """
class Parent:
    pass

class Child(Parent):
    def method(self):
        pass
"""
    
    root_node = parser.parse_content(content)
    assert root_node is not None
    
    relationships = parser.extract_relationships(root_node)
    
    assert "CONTAINS" in relationships
    assert len(relationships["CONTAINS"]) > 0

