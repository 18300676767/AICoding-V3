"""
项目快照测试
"""

import pytest
import json
from pathlib import Path

from src.modules.project.snapshot import ProjectSnapshot, SnapshotGenerator


def test_project_snapshot_to_dict(temp_workspace):
    """测试快照转换为字典"""
    snapshot = ProjectSnapshot(
        workspace_root=str(temp_workspace),
        files=[{"path": "test.txt", "size": 10, "hash": "abc123"}],
        metadata={"timestamp": 1234567890, "version": "1.0"},
    )
    
    data = snapshot.to_dict()
    
    assert data["workspace_root"] == str(temp_workspace)
    assert len(data["files"]) == 1
    assert data["metadata"]["timestamp"] == 1234567890
    assert data["metadata"]["version"] == "1.0"


def test_project_snapshot_save_and_load(temp_workspace):
    """测试快照保存和加载"""
    snapshot = ProjectSnapshot(
        workspace_root=str(temp_workspace),
        files=[{"path": "test.txt", "size": 10, "hash": "abc123"}],
        metadata={"timestamp": 1234567890},
    )
    
    snapshot_path = temp_workspace / "snapshot.json"
    snapshot.save(snapshot_path)
    
    assert snapshot_path.exists()
    
    loaded = ProjectSnapshot.load(snapshot_path)
    
    assert loaded.workspace_root == str(temp_workspace)
    assert len(loaded.files) == 1
    assert loaded.files[0]["path"] == "test.txt"


@pytest.mark.asyncio
async def test_snapshot_generator_generate(temp_workspace):
    """测试生成快照"""
    # 创建测试文件
    (temp_workspace / "test1.txt").write_text("content1")
    (temp_workspace / "test2.py").write_text("content2")
    (temp_workspace / "subdir").mkdir()
    (temp_workspace / "subdir" / "test3.txt").write_text("content3")
    
    generator = SnapshotGenerator(workspace_root=temp_workspace)
    snapshot = await generator.generate()
    
    assert snapshot.workspace_root == str(temp_workspace)
    assert len(snapshot.files) >= 3
    assert snapshot.metadata["file_count"] == len(snapshot.files)


@pytest.mark.asyncio
async def test_snapshot_generator_with_include_patterns(temp_workspace):
    """测试使用包含模式生成快照"""
    (temp_workspace / "test1.txt").write_text("content1")
    (temp_workspace / "test2.py").write_text("content2")
    
    generator = SnapshotGenerator(workspace_root=temp_workspace)
    snapshot = await generator.generate(include_patterns=["*.py"])
    
    # 应该只包含 .py 文件
    assert all(f["path"].endswith(".py") for f in snapshot.files)


@pytest.mark.asyncio
async def test_snapshot_generator_with_exclude_patterns(temp_workspace):
    """测试使用排除模式生成快照"""
    (temp_workspace / "test1.txt").write_text("content1")
    (temp_workspace / "test2.pyc").write_text("content2")
    
    generator = SnapshotGenerator(workspace_root=temp_workspace)
    snapshot = await generator.generate(exclude_patterns=["*.pyc"])
    
    # 不应该包含 .pyc 文件
    assert not any(f["path"].endswith(".pyc") for f in snapshot.files)


def test_snapshot_generator_compare(temp_workspace):
    """测试快照比较"""
    snapshot1 = ProjectSnapshot(
        workspace_root=str(temp_workspace),
        files=[
            {"path": "file1.txt", "hash": "hash1"},
            {"path": "file2.txt", "hash": "hash2"},
        ],
    )
    
    snapshot2 = ProjectSnapshot(
        workspace_root=str(temp_workspace),
        files=[
            {"path": "file1.txt", "hash": "hash1_modified"},  # 修改
            {"path": "file3.txt", "hash": "hash3"},  # 新增
            # file2.txt 被删除
        ],
    )
    
    generator = SnapshotGenerator(workspace_root=temp_workspace)
    result = generator.compare(snapshot1, snapshot2)
    
    assert "added" in result
    assert "deleted" in result
    assert "modified" in result
    assert "file3.txt" in result["added"]
    assert "file2.txt" in result["deleted"]
    assert "file1.txt" in result["modified"]


def test_snapshot_generator_calculate_file_hash(temp_workspace):
    """测试计算文件哈希"""
    test_file = temp_workspace / "test.txt"
    test_file.write_text("test content")
    
    generator = SnapshotGenerator(workspace_root=temp_workspace)
    hash_value = generator._calculate_file_hash(test_file)
    
    assert hash_value is not None
    assert len(hash_value) == 64  # SHA256 哈希长度

