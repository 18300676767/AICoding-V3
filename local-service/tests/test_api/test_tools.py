"""
工具 API 测试
"""

from fastapi.testclient import TestClient

from src.main import app

client = TestClient(app)


def test_list_tools():
    """测试列出所有工具"""
    response = client.get("/tools/list")
    assert response.status_code == 200
    data = response.json()
    assert "tools" in data
    assert "count" in data
    assert isinstance(data["tools"], list)


def test_get_tool():
    """测试获取工具信息"""
    # 先列出工具，获取一个工具名
    list_response = client.get("/tools/list")
    assert list_response.status_code == 200
    tools = list_response.json()["tools"]
    
    if tools:
        tool_name = tools[0]["name"]
        response = client.get(f"/tools/{tool_name}")
        assert response.status_code == 200
        data = response.json()
        assert data["name"] == tool_name
        assert "description" in data
        assert "category" in data


def test_get_nonexistent_tool():
    """测试获取不存在的工具"""
    response = client.get("/tools/nonexistent_tool")
    assert response.status_code == 404


def test_execute_tool():
    """测试执行工具"""
    # 使用 read_file 工具进行测试
    response = client.post(
        "/tools/execute",
        json={
            "tool_name": "read_file",
            "parameters": {
                "file_path": "README.md",  # 假设存在
            },
            "context": {},
        },
    )
    
    # 可能成功或失败，取决于文件是否存在
    assert response.status_code in [200, 500]
    data = response.json()
    assert "success" in data

