# Local Service API 文档

## 概述

Local Service 是作为 VS Code 插件和 Remote Service 之间的桥梁，提供本地工具执行、文件操作、代码分析等功能。

**基础 URL**: `http://localhost:3001`（默认）

**版本**: 0.1.0

## 目录

- [HTTP API](#http-api)
  - [健康检查](#健康检查)
  - [工具执行](#工具执行)
- [WebSocket API](#websocket-api)
  - [连接](#连接)
  - [消息协议](#消息协议)
- [内置工具](#内置工具)
  - [文件操作工具](#文件操作工具)
  - [命令执行工具](#命令执行工具)
  - [代码分析工具](#代码分析工具)
  - [验证工具](#验证工具)

---

## HTTP API

### 健康检查

#### GET /

根路径，返回服务基本信息。

**响应示例**:
```json
{
  "service": "Local Service",
  "version": "0.1.0",
  "status": "running"
}
```

#### GET /health

健康检查端点。

**响应示例**:
```json
{
  "status": "healthy",
  "service": "local-service",
  "version": "0.1.0"
}
```

#### GET /health/ready

就绪检查端点，用于检查服务是否准备好接收请求。

**响应示例**:
```json
{
  "status": "ready",
  "service": "local-service"
}
```

#### GET /health/live

存活检查端点，用于检查服务是否存活。

**响应示例**:
```json
{
  "status": "alive",
  "service": "local-service"
}
```

---

### 工具执行

#### POST /tools/execute

执行工具。

**请求体**:
```json
{
  "tool_name": "read_file",
  "parameters": {
    "file_path": "README.md"
  },
  "context": {
    "workspace_root": "/path/to/workspace",
    "user_id": "user123",
    "session_id": "session456",
    "request_id": "req789"
  }
}
```

**参数说明**:
- `tool_name` (string, 必需): 工具名称
- `parameters` (object, 必需): 工具参数，具体参数取决于工具
- `context` (object, 可选): 执行上下文
  - `workspace_root` (string): 工作区根目录
  - `user_id` (string): 用户 ID
  - `session_id` (string): 会话 ID
  - `request_id` (string): 请求 ID

**响应示例**:
```json
{
  "success": true,
  "data": {
    "file_path": "/path/to/README.md",
    "content": "文件内容...",
    "size": 1024
  },
  "error": null,
  "metadata": {}
}
```

**错误响应**:
```json
{
  "success": false,
  "data": null,
  "error": "工具执行失败: 文件不存在",
  "metadata": {}
}
```

#### GET /tools/list

列出所有可用工具。

**响应示例**:
```json
{
  "tools": [
    {
      "name": "read_file",
      "description": "读取文件内容",
      "category": "file_operation",
      "architecture": "local"
    },
    {
      "name": "list_files",
      "description": "列出目录中的文件",
      "category": "file_operation",
      "architecture": "local"
    }
  ],
  "count": 7
}
```

#### GET /tools/{tool_name}

获取指定工具的详细信息。

**路径参数**:
- `tool_name` (string): 工具名称

**响应示例**:
```json
{
  "name": "read_file",
  "description": "读取文件内容",
  "category": "file_operation",
  "architecture": "local",
  "parameters": {
    "type": "object",
    "properties": {
      "file_path": {
        "type": "string",
        "description": "文件路径（相对或绝对）"
      },
      "encoding": {
        "type": "string",
        "description": "文件编码（默认 utf-8）",
        "default": "utf-8"
      }
    },
    "required": ["file_path"]
  }
}
```

**错误响应** (404):
```json
{
  "detail": "工具 nonexistent_tool 不存在"
}
```

---

## WebSocket API

### 连接

#### WS /ws

WebSocket 连接端点。

**查询参数**:
- `client_id` (string, 可选): 客户端 ID，如果不提供会自动生成

**连接示例**:
```javascript
const ws = new WebSocket('ws://localhost:3001/ws?client_id=my_client');
```

**连接成功后**，服务器会发送欢迎消息：
```json
{
  "type": "pong",
  "data": {
    "message": "Connected",
    "client_id": "my_client"
  },
  "timestamp": 1234567890.123
}
```

### 消息协议

所有 WebSocket 消息都遵循以下格式：

```json
{
  "type": "消息类型",
  "id": "消息ID（可选）",
  "data": {
    // 消息数据
  },
  "timestamp": 1234567890.123
}
```

#### 消息类型

- `tool_request`: 工具调用请求
- `tool_response`: 工具调用响应
- `tool_stream`: 工具执行流式输出
- `file_save`: 保存文件请求
- `file_save_response`: 保存文件响应
- `ping`: 心跳
- `pong`: 心跳响应
- `error`: 错误消息

#### 工具调用请求

**发送**:
```json
{
  "type": "tool_request",
  "id": "req_123",
  "data": {
    "tool_name": "read_file",
    "parameters": {
      "file_path": "README.md"
    },
    "context": {}
  }
}
```

**响应**:
```json
{
  "type": "tool_response",
  "id": "req_123",
  "data": {
    "success": true,
    "data": {
      "file_path": "/path/to/README.md",
      "content": "文件内容...",
      "size": 1024
    },
    "error": null,
    "metadata": {}
  }
}
```

#### 文件保存请求

**发送**:
```json
{
  "type": "file_save",
  "id": "save_123",
  "data": {
    "file_path": "test.txt",
    "content": "文件内容",
    "encoding": "utf-8"
  }
}
```

**响应**:
```json
{
  "type": "file_save_response",
  "id": "save_123",
  "data": {
    "success": true,
    "message": "文件保存成功"
  }
}
```

#### 心跳

**发送**:
```json
{
  "type": "ping",
  "data": {}
}
```

**响应**:
```json
{
  "type": "pong",
  "data": {
    "message": "pong"
  }
}
```

---

## 内置工具

### 文件操作工具

#### read_file

读取文件内容。

**参数**:
- `file_path` (string, 必需): 文件路径（相对或绝对）
- `encoding` (string, 可选): 文件编码，默认 `utf-8`

**示例**:
```json
{
  "tool_name": "read_file",
  "parameters": {
    "file_path": "src/main.py",
    "encoding": "utf-8"
  }
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "file_path": "/path/to/src/main.py",
    "content": "文件内容...",
    "size": 1024
  }
}
```

#### list_files

列出目录中的文件。

**参数**:
- `directory_path` (string, 可选): 目录路径，默认为工作区根目录
- `recursive` (boolean, 可选): 是否递归列出，默认 `false`
- `include_hidden` (boolean, 可选): 是否包含隐藏文件，默认 `false`

**示例**:
```json
{
  "tool_name": "list_files",
  "parameters": {
    "directory_path": "src",
    "recursive": true,
    "include_hidden": false
  }
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "files": [
      {
        "path": "src/main.py",
        "type": "file",
        "size": 1024
      },
      {
        "path": "src/utils",
        "type": "directory"
      }
    ],
    "count": 2
  }
}
```

#### search_code

在代码中搜索。

**参数**:
- `pattern` (string, 必需): 搜索模式（正则表达式）
- `file_path` (string, 可选): 文件路径（单文件搜索）
- `directory_path` (string, 可选): 目录路径（目录搜索）
- `case_sensitive` (boolean, 可选): 是否区分大小写，默认 `false`
- `max_results` (integer, 可选): 最大结果数，默认 `100`

**示例**:
```json
{
  "tool_name": "search_code",
  "parameters": {
    "pattern": "def.*function",
    "directory_path": "src",
    "case_sensitive": false,
    "max_results": 50
  }
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "matches": [
      {
        "file_path": "src/main.py",
        "line": 10,
        "content": "def my_function():",
        "match": "def my_function"
      }
    ],
    "count": 1
  }
}
```

#### apply_code_changes

应用代码变更。

**参数**:
- `file_path` (string, 必需): 文件路径
- `changes` (array, 必需): 变更列表
  - `type` (string): 变更类型（`replace`, `insert`, `delete`）
  - `start_line` (integer): 起始行号
  - `end_line` (integer): 结束行号
  - `content` (string): 新内容（`replace` 和 `insert` 需要）

**示例**:
```json
{
  "tool_name": "apply_code_changes",
  "parameters": {
    "file_path": "src/main.py",
    "changes": [
      {
        "type": "replace",
        "start_line": 10,
        "end_line": 12,
        "content": "new code\nhere"
      }
    ]
  }
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "file_path": "/path/to/src/main.py",
    "changes_applied": 1,
    "backup_path": "/path/to/src/main.py.backup"
  }
}
```

---

### 命令执行工具

#### execute_command

执行系统命令。

**参数**:
- `command` (string, 必需): 命令字符串
- `cwd` (string, 可选): 工作目录
- `timeout` (integer, 可选): 超时时间（秒）
- `use_shell` (boolean, 可选): 是否使用 shell 执行，默认 `false`

**安全限制**:
- 禁止执行危险命令（如 `rm -rf`, `format`, `shutdown` 等）
- 命令执行有超时限制

**示例**:
```json
{
  "tool_name": "execute_command",
  "parameters": {
    "command": "python --version",
    "timeout": 10
  }
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "stdout": "Python 3.10.0\n",
    "stderr": "",
    "exit_code": 0
  }
}
```

---

### 代码分析工具

#### analyze_code_structure

分析代码结构。

**参数**:
- `file_path` (string, 可选): 文件路径（单文件分析）
- `directory_path` (string, 可选): 目录路径（目录分析）
- `language` (string, 可选): 编程语言，默认自动检测

**示例**:
```json
{
  "tool_name": "analyze_code_structure",
  "parameters": {
    "file_path": "src/main.py"
  }
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "file_path": "/path/to/src/main.py",
    "language": "python",
    "classes": [
      {
        "name": "MyClass",
        "line": 10,
        "methods": ["method1", "method2"]
      }
    ],
    "functions": [
      {
        "name": "my_function",
        "line": 20,
        "parameters": ["param1", "param2"]
      }
    ],
    "imports": ["os", "sys"],
    "relationships": [
      {
        "type": "CALLS",
        "from": "MyClass.method1",
        "to": "my_function"
      }
    ],
    "statistics": {
      "class_count": 1,
      "function_count": 1,
      "import_count": 2
    }
  }
}
```

---

### 验证工具

#### check_syntax

检查代码语法。

**参数**:
- `file_path` (string, 必需): 文件路径
- `language` (string, 可选): 编程语言，默认自动检测

**示例**:
```json
{
  "tool_name": "check_syntax",
  "parameters": {
    "file_path": "src/main.py",
    "language": "python"
  }
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "valid": true,
    "errors": []
  }
}
```

**错误响应**:
```json
{
  "success": true,
  "data": {
    "valid": false,
    "errors": [
      {
        "line": 10,
        "column": 5,
        "message": "SyntaxError: invalid syntax"
      }
    ]
  }
}
```

---

## 错误处理

### HTTP 错误码

- `200 OK`: 请求成功
- `400 Bad Request`: 请求参数错误
- `404 Not Found`: 资源不存在
- `500 Internal Server Error`: 服务器内部错误

### 错误响应格式

```json
{
  "detail": "错误描述"
}
```

### WebSocket 错误消息

```json
{
  "type": "error",
  "data": {
    "error": "错误描述"
  }
}
```

---

## 使用示例

### Python 示例

```python
import httpx

async def main():
    async with httpx.AsyncClient() as client:
        # 执行工具
        response = await client.post(
            "http://localhost:3001/tools/execute",
            json={
                "tool_name": "read_file",
                "parameters": {
                    "file_path": "README.md"
                }
            }
        )
        result = response.json()
        print(result)

if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
```

### JavaScript 示例

```javascript
// HTTP API
async function executeTool() {
  const response = await fetch('http://localhost:3001/tools/execute', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      tool_name: 'read_file',
      parameters: {
        file_path: 'README.md'
      }
    })
  });
  const result = await response.json();
  console.log(result);
}

// WebSocket API
const ws = new WebSocket('ws://localhost:3001/ws?client_id=my_client');

ws.onopen = () => {
  console.log('Connected');
  
  // 发送工具调用请求
  ws.send(JSON.stringify({
    type: 'tool_request',
    id: 'req_123',
    data: {
      tool_name: 'read_file',
      parameters: {
        file_path: 'README.md'
      }
    }
  }));
};

ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  console.log('Received:', message);
};
```

---

## 注意事项

1. **工作区路径**: 所有相对路径都相对于配置的工作区根目录
2. **命令安全**: 危险命令会被阻止执行
3. **超时限制**: 命令执行有超时限制，默认值可在配置中设置
4. **文件大小**: 大文件可能不会被完整读取，有大小限制
5. **编码**: 文件操作默认使用 UTF-8 编码

---

## 更新日志

### v0.1.0 (2024-12-19)
- 初始版本
- 实现基础 HTTP API
- 实现 WebSocket API
- 实现 7 个内置工具

