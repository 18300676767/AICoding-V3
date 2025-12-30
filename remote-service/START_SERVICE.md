# Remote Service 启动指南

## 服务状态

✅ **服务已成功启动！**

- **服务地址**: http://localhost:8001
- **API 文档**: http://localhost:8001/docs
- **健康检查**: http://localhost:8001/health
- **Prometheus 指标**: http://localhost:8001/metrics

## 启动方式

### 方式1：使用启动脚本（推荐）

```bash
# Python 脚本
python start.py

# Windows 批处理
start.bat

# Linux/Mac Shell
./start.sh
```

### 方式2：直接运行

```bash
python -m backend.src.main
```

### 方式3：使用 uvicorn

```bash
uvicorn backend.src.main:app --reload --host 0.0.0.0 --port 8001
```

## 配置说明

### 必需配置

服务可以在没有 LLM 配置的情况下启动，但聊天功能需要配置 LLM。

### 可选配置

1. **LLM 配置**（至少配置一个）
   - OpenAI: 设置 `LLM_OPENAI_API_KEY`
   - Azure OpenAI: 设置 `LLM_AZURE_OPENAI_API_KEY`
   - Qwen: 设置 `LLM_QWEN_API_KEY`
   - 阿里灵积: 设置 `LLM_DASHSCOPE_API_KEY`

2. **Redis 配置**（可选）
   - 用于状态存储和缓存
   - 默认: `localhost:6379`

3. **图数据库配置**（可选）
   - Neo4j 或 ArangoDB
   - 用于代码关系存储

## 测试服务

### 1. 健康检查

```bash
curl http://localhost:8001/health
```

### 2. 查看 API 文档

打开浏览器访问: http://localhost:8001/docs

### 3. 测试聊天接口

```bash
curl -X POST http://localhost:8001/api/v1/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Hello", "workspace_root": "."}'
```

## 停止服务

按 `Ctrl+C` 停止服务，或使用任务管理器结束 Python 进程。

## 常见问题

### 1. 端口被占用

如果 8001 端口被占用，可以修改 `.env` 文件中的 `PORT` 配置。

### 2. LLM 配置错误

如果聊天接口返回错误，检查 LLM API 密钥是否正确配置。

### 3. Redis 连接失败

Redis 是可选的，如果未配置或连接失败，服务仍可运行，但部分功能可能受限。

