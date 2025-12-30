"""
文件写入器测试
"""

import pytest

from src.modules.file_system.writer import FileWriter


@pytest.mark.asyncio
async def test_write_file_success(temp_workspace):
    """测试成功写入文件"""
    writer = FileWriter(temp_workspace)
    
    content = "Test content\nLine 2"
    file_path = "test_write.txt"
    
    success, error, actual_path = await writer.write_file(file_path, content)
    
    assert success is True
    assert error is None
    assert actual_path is not None
    
    # 验证文件内容
    written_file = temp_workspace / file_path
    assert written_file.exists()
    assert written_file.read_text(encoding="utf-8") == content


@pytest.mark.asyncio
async def test_write_file_create_dirs(temp_workspace):
    """测试创建目录"""
    writer = FileWriter(temp_workspace)
    
    content = "Test content"
    file_path = "subdir/nested/test.txt"
    
    success, error, actual_path = await writer.write_file(file_path, content, create_dirs=True)
    
    assert success is True
    assert error is None
    
    # 验证文件存在
    written_file = temp_workspace / file_path
    assert written_file.exists()
    assert written_file.read_text(encoding="utf-8") == content


@pytest.mark.asyncio
async def test_append_file(temp_workspace):
    """测试追加文件"""
    writer = FileWriter(temp_workspace)
    
    file_path = "test_append.txt"
    initial_content = "Initial content\n"
    append_content = "Appended content"
    
    # 先写入初始内容
    await writer.write_file(file_path, initial_content)
    
    # 追加内容
    success, error, actual_path = await writer.append_file(file_path, append_content)
    
    assert success is True
    assert error is None
    
    # 验证文件内容
    written_file = temp_workspace / file_path
    content = written_file.read_text(encoding="utf-8")
    assert initial_content in content
    assert append_content in content

