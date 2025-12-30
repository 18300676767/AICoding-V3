"""
文件读取器测试
"""

import pytest

from src.modules.file_system.reader import FileReader


@pytest.mark.asyncio
async def test_read_file_success(sample_file, temp_workspace):
    """测试成功读取文件"""
    reader = FileReader(temp_workspace)
    
    success, content, actual_path = await reader.read_file(str(sample_file.relative_to(temp_workspace)))
    
    assert success is True
    assert content is not None
    assert "Hello, World!" in content
    assert actual_path is not None


@pytest.mark.asyncio
async def test_read_file_not_found(temp_workspace):
    """测试读取不存在的文件"""
    reader = FileReader(temp_workspace)
    
    success, content, actual_path = await reader.read_file("nonexistent.txt")
    
    assert success is False
    # 路径验证可能先于文件存在性检查，所以错误信息可能是"路径不在工作区内"或"不存在"
    assert "不存在" in content or "路径不在工作区内" in content
    assert actual_path is None


@pytest.mark.asyncio
async def test_read_file_lines(sample_file, temp_workspace):
    """测试读取文件指定行"""
    reader = FileReader(temp_workspace)
    
    success, lines, actual_path = await reader.read_file_lines(
        str(sample_file.relative_to(temp_workspace)),
        start_line=1,
        end_line=1,
    )
    
    assert success is True
    assert lines is not None
    assert len(lines) == 1
    assert "Hello, World!" in lines[0]


@pytest.mark.asyncio
async def test_read_file_path_validation(temp_workspace):
    """测试路径验证"""
    reader = FileReader(temp_workspace)
    
    # 尝试读取工作区外的文件
    import os
    outside_path = os.path.abspath("/etc/passwd") if os.name != "nt" else "C:\\Windows\\System32"
    
    success, content, actual_path = await reader.read_file(outside_path)
    
    # 应该失败或返回 None
    assert success is False or actual_path is None

