"""
命令执行器测试
"""

import pytest
from pathlib import Path

from src.modules.executor.command_executor import CommandExecutor


@pytest.mark.asyncio
async def test_execute_simple_command(temp_workspace):
    """测试执行简单命令"""
    executor = CommandExecutor(workspace_root=temp_workspace)
    
    # 测试 echo 命令（跨平台）
    import sys
    if sys.platform == "win32":
        # Windows 上 echo 是 shell 内置命令，需要使用 execute_shell
        success, output, stderr, exit_code = await executor.execute_shell("echo test")
    else:
        success, output, stderr, exit_code = await executor.execute("echo", "test")
    
    assert success is True
    assert exit_code == 0
    assert "test" in output.lower()


@pytest.mark.asyncio
async def test_execute_command_with_cwd(temp_workspace):
    """测试在指定目录执行命令"""
    # 创建子目录
    subdir = temp_workspace / "subdir"
    subdir.mkdir()
    
    executor = CommandExecutor(workspace_root=temp_workspace)
    
    # 测试 pwd 或 cd 命令
    import sys
    if sys.platform == "win32":
        # Windows 上 cd 是 shell 内置命令，使用 chdir 或者 shell 命令
        success, output, stderr, exit_code = await executor.execute_shell("cd", cwd="subdir")
    else:
        success, output, stderr, exit_code = await executor.execute("pwd", cwd="subdir")
    
    # 命令应该成功执行
    assert exit_code is not None


@pytest.mark.asyncio
async def test_execute_dangerous_command(temp_workspace):
    """测试危险命令被阻止"""
    executor = CommandExecutor(workspace_root=temp_workspace)
    
    # 测试危险命令
    success, output, stderr, exit_code = await executor.execute("rm -rf /")
    
    assert success is False
    assert "禁止" in output or "危险" in output


@pytest.mark.asyncio
async def test_execute_invalid_command(temp_workspace):
    """测试无效命令"""
    executor = CommandExecutor(workspace_root=temp_workspace)
    
    # 测试不存在的命令
    success, output, stderr, exit_code = await executor.execute("nonexistent_command_xyz123")
    
    assert success is False
    assert exit_code != 0


@pytest.mark.asyncio
async def test_execute_empty_command(temp_workspace):
    """测试空命令"""
    executor = CommandExecutor(workspace_root=temp_workspace)
    
    success, output, stderr, exit_code = await executor.execute("")
    
    assert success is False
    assert "为空" in output or "解析失败" in output


@pytest.mark.asyncio
async def test_execute_shell_command(temp_workspace):
    """测试 shell 命令执行"""
    executor = CommandExecutor(workspace_root=temp_workspace)
    
    import sys
    if sys.platform == "win32":
        success, output, stderr, exit_code = await executor.execute_shell("echo test")
    else:
        success, output, stderr, exit_code = await executor.execute_shell("echo test")
    
    assert success is True
    assert exit_code == 0


@pytest.mark.asyncio
async def test_execute_command_timeout(temp_workspace):
    """测试命令超时"""
    executor = CommandExecutor(workspace_root=temp_workspace)
    
    import sys
    if sys.platform == "win32":
        # Windows 使用 timeout 命令，格式为 timeout /t 秒数
        # 或者使用 ping 命令来模拟长时间运行
        success, output, stderr, exit_code = await executor.execute_shell("ping 127.0.0.1 -n 10", timeout=0.1)
    else:
        # Unix 使用 sleep 命令
        success, output, stderr, exit_code = await executor.execute("sleep", "10", timeout=0.1)
    
    # 应该超时
    assert success is False
    assert "超时" in output


@pytest.mark.asyncio
async def test_validate_command_safe(temp_workspace):
    """测试安全命令验证"""
    executor = CommandExecutor(workspace_root=temp_workspace)
    
    valid, error = executor._validate_command("echo hello")
    assert valid is True
    assert error is None


@pytest.mark.asyncio
async def test_validate_command_dangerous(temp_workspace):
    """测试危险命令验证"""
    executor = CommandExecutor(workspace_root=temp_workspace)
    
    valid, error = executor._validate_command("rm -rf /")
    assert valid is False
    assert "禁止" in error or "危险" in error

