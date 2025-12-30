"""
代码搜索器测试
"""

import pytest

from src.modules.file_system.searcher import CodeSearcher


@pytest.mark.asyncio
async def test_search_in_file(temp_workspace):
    """测试在文件中搜索"""
    # 创建测试文件
    test_file = temp_workspace / "test_search.txt"
    test_file.write_text("Hello, World!\nThis is a test.\nHello again!", encoding="utf-8")
    
    searcher = CodeSearcher(temp_workspace)
    
    success, matches, actual_path = await searcher.search_in_file(
        str(test_file.relative_to(temp_workspace)),
        "Hello",
        case_sensitive=False,
    )
    
    assert success is True
    assert matches is not None
    assert len(matches) == 2  # 应该找到两处
    assert actual_path is not None


@pytest.mark.asyncio
async def test_search_in_directory(temp_workspace):
    """测试在目录中搜索"""
    # 创建多个测试文件
    (temp_workspace / "file1.txt").write_text("Hello from file1", encoding="utf-8")
    (temp_workspace / "file2.txt").write_text("Hello from file2", encoding="utf-8")
    (temp_workspace / "file3.txt").write_text("No match here", encoding="utf-8")
    
    searcher = CodeSearcher(temp_workspace)
    
    success, matches, actual_path = await searcher.search_in_directory(
        str(temp_workspace),
        "Hello",
        file_pattern="*.txt",
    )
    
    assert success is True
    assert matches is not None
    assert len(matches) == 2  # 应该找到两处


@pytest.mark.asyncio
async def test_search_regex(temp_workspace):
    """测试正则表达式搜索"""
    test_file = temp_workspace / "test_regex.txt"
    test_file.write_text("test123\nabc456\ndef789", encoding="utf-8")
    
    searcher = CodeSearcher(temp_workspace)
    
    success, matches, actual_path = await searcher.search_in_file(
        str(test_file.relative_to(temp_workspace)),
        r"\d{3}",  # 匹配三位数字
        use_regex=True,
    )
    
    assert success is True
    assert matches is not None
    assert len(matches) == 3  # 应该找到三处数字

