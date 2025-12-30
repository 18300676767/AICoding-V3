"""
上下文采集器测试
"""

import pytest

from src.modules.context.collector import ContextCollector


@pytest.mark.asyncio
async def test_collect_workspace_context(temp_workspace, test_config):
    """测试采集工作区上下文"""
    collector = ContextCollector()
    
    context = await collector.collect_workspace_context()
    
    assert "workspace_root" in context
    assert "project_structure" in context


@pytest.mark.asyncio
async def test_collect_file_context(temp_workspace, sample_file):
    """测试采集文件上下文"""
    collector = ContextCollector(workspace_root=temp_workspace)
    
    # 使用相对路径
    context = await collector.collect_file_context([str(sample_file.relative_to(temp_workspace))])
    
    assert "files" in context
    assert "file_count" in context
    assert context["file_count"] == 1
    assert len(context["files"]) == 1
    # 规范化路径进行比较（Windows 路径可能有短名称和完整名称的区别）
    from pathlib import Path
    assert Path(context["files"][0]["path"]).resolve() == Path(sample_file).resolve()
    assert "content" in context["files"][0]


@pytest.mark.asyncio
async def test_collect_file_context_multiple(temp_workspace, sample_file, sample_python_file):
    """测试采集多个文件上下文"""
    collector = ContextCollector(workspace_root=temp_workspace)
    
    context = await collector.collect_file_context([
        str(sample_file.relative_to(temp_workspace)),
        str(sample_python_file.relative_to(temp_workspace)),
    ])
    
    assert context["file_count"] == 2
    assert len(context["files"]) == 2


@pytest.mark.asyncio
async def test_collect_file_context_with_max_lines(temp_workspace, sample_file):
    """测试采集文件上下文（限制行数）"""
    collector = ContextCollector(workspace_root=temp_workspace)
    
    context = await collector.collect_file_context([str(sample_file.relative_to(temp_workspace))], max_lines=1)
    
    assert context["file_count"] == 1
    assert len(context["files"]) == 1


@pytest.mark.asyncio
async def test_collect_file_context_nonexistent(temp_workspace):
    """测试采集不存在的文件上下文"""
    collector = ContextCollector()
    
    context = await collector.collect_file_context(["nonexistent_file.txt"])
    
    assert context["file_count"] == 0
    assert len(context["files"]) == 0


@pytest.mark.asyncio
async def test_collect_full_context(temp_workspace, sample_file):
    """测试采集完整上下文"""
    collector = ContextCollector()
    
    context = await collector.collect_full_context(
        file_paths=[str(sample_file)],
        include_workspace=True,
    )
    
    assert "workspace" in context
    assert "files" in context


@pytest.mark.asyncio
async def test_collect_full_context_no_workspace(temp_workspace, sample_file):
    """测试采集完整上下文（不包含工作区）"""
    collector = ContextCollector()
    
    context = await collector.collect_full_context(
        file_paths=[str(sample_file)],
        include_workspace=False,
    )
    
    assert "workspace" not in context
    assert "files" in context

