"""
工作区上下文测试
"""

import pytest
from pathlib import Path

from src.modules.context.workspace import WorkspaceContext


@pytest.mark.asyncio
async def test_collect_workspace_context(temp_workspace):
    """测试采集工作区上下文"""
    context_collector = WorkspaceContext(workspace_root=temp_workspace)
    
    context = await context_collector.collect()
    
    assert "workspace_root" in context
    assert context["workspace_root"] == str(temp_workspace)
    assert "project_structure" in context
    assert "config_files" in context
    assert "dependencies" in context


@pytest.mark.asyncio
async def test_get_project_structure(temp_workspace):
    """测试获取项目结构"""
    # 创建测试文件和目录
    (temp_workspace / "test_file.txt").write_text("test")
    (temp_workspace / "test_dir").mkdir()
    
    context_collector = WorkspaceContext(workspace_root=temp_workspace)
    structure = await context_collector._get_project_structure()
    
    assert "directories" in structure
    assert "files" in structure
    assert "test_dir" in structure["directories"]
    assert "test_file.txt" in structure["files"]


@pytest.mark.asyncio
async def test_find_config_files(temp_workspace):
    """测试查找配置文件"""
    # 创建配置文件
    (temp_workspace / "requirements.txt").write_text("pytest==7.0.0")
    (temp_workspace / "README.md").write_text("# Test")
    
    context_collector = WorkspaceContext(workspace_root=temp_workspace)
    config_files = await context_collector._find_config_files()
    
    assert isinstance(config_files, list)
    assert len(config_files) >= 2
    paths = [f["path"] for f in config_files]
    assert "requirements.txt" in paths
    assert "README.md" in paths


@pytest.mark.asyncio
async def test_get_dependencies_python(temp_workspace):
    """测试获取 Python 依赖"""
    # 创建 requirements.txt
    (temp_workspace / "requirements.txt").write_text("pytest==7.0.0\nfastapi==0.100.0")
    
    context_collector = WorkspaceContext(workspace_root=temp_workspace)
    dependencies = await context_collector._get_dependencies()
    
    assert "python" in dependencies
    assert "pytest==7.0.0" in dependencies["python"]
    assert "fastapi==0.100.0" in dependencies["python"]


@pytest.mark.asyncio
async def test_get_dependencies_nodejs(temp_workspace):
    """测试获取 Node.js 依赖"""
    import json
    
    # 创建 package.json
    package_json = {
        "name": "test",
        "dependencies": {
            "express": "^4.18.0"
        },
        "devDependencies": {
            "typescript": "^5.0.0"
        }
    }
    (temp_workspace / "package.json").write_text(json.dumps(package_json))
    
    context_collector = WorkspaceContext(workspace_root=temp_workspace)
    dependencies = await context_collector._get_dependencies()
    
    assert "nodejs" in dependencies
    assert "express" in dependencies["nodejs"]
    assert "typescript" in dependencies["nodejs"]

