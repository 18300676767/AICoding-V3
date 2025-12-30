"""
pytest 配置和共享 fixtures
"""

import tempfile
from pathlib import Path

import pytest

from src.config import Settings, get_config


@pytest.fixture
def temp_workspace():
    """创建临时工作区"""
    with tempfile.TemporaryDirectory() as tmpdir:
        workspace = Path(tmpdir)
        yield workspace


@pytest.fixture
def test_config(temp_workspace):
    """测试配置"""
    config = Settings(
        workspace_root=str(temp_workspace),
        port=3001,
        host="127.0.0.1",
        debug=True,
        log_level="DEBUG",
    )
    return config


@pytest.fixture
def sample_file(temp_workspace):
    """创建示例文件"""
    file_path = temp_workspace / "test_file.txt"
    file_path.write_text("Hello, World!\nThis is a test file.", encoding="utf-8")
    return file_path


@pytest.fixture
def sample_python_file(temp_workspace):
    """创建示例 Python 文件"""
    content = """
class TestClass:
    def __init__(self):
        self.value = 10
    
    def test_method(self):
        return self.value

def test_function():
    return "test"
"""
    file_path = temp_workspace / "test.py"
    file_path.write_text(content, encoding="utf-8")
    return file_path

