# Remote Service

远程/云端服务层，负责 LLM 调用、意图识别、任务链构建和对话管理。

## 功能特性

- ✅ 多 LLM 适配器支持（OpenAI、Azure、Qwen、阿里灵积）
- ✅ 意图识别（LLM + 规则降级）
- ✅ 任务链构建（LLM + 规则降级）
- ✅ 对话管理和历史记录
- ✅ 流式响应（SSE）
- ✅ Redis 状态存储和缓存
- ✅ 图数据库支持（Neo4j/ArangoDB）
- ✅ 安全认证和限流
- ✅ Prometheus 指标收集
- ✅ 完整的测试覆盖

## 快速开始

### 安装

```bash
# 创建虚拟环境
python -m venv venv
source venv/bin/activate  # Linux/Mac
venv\Scripts\activate  # Windows

# 安装依赖
pip install -r requirements.txt
```

### 配置

创建 `.env` 文件：

```env
LLM_PROVIDER=openai
LLM_OPENAI_API_KEY=your-api-key
```

### 运行

```bash
# 方式1：使用启动脚本（推荐）
python start.py

# 方式2：直接运行
python -m backend.src.main

# 方式3：使用 uvicorn
uvicorn backend.src.main:app --reload --host 0.0.0.0 --port 8001

# Windows 批处理
start.bat

# Linux/Mac Shell
./start.sh
```

服务启动后，访问：
- **API 文档**: http://localhost:8001/docs
- **健康检查**: http://localhost:8001/health
- **Prometheus 指标**: http://localhost:8001/metrics

### 测试

```bash
# 运行所有测试
pytest

# 运行特定测试
pytest tests/test_message.py

# 生成覆盖率报告
pytest --cov=backend --cov-report=html
```

## API 文档

访问 `http://localhost:8000/docs` 查看 Swagger UI 文档。

详细 API 文档请参考 [docs/API.md](docs/API.md)。

## 部署

详细部署指南请参考 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)。

## 开发

开发指南请参考 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 项目结构

```
remote-service/
├── backend/          # 编排与网关层
│   └── src/
│       ├── modules/
│       │   ├── message/      # M01: 消息处理
│       │   ├── intent/       # 意图识别
│       │   ├── orchestrator/ # M07: 计划与编排
│       │   ├── conversation/ # 对话管理
│       │   ├── router/       # 路由与网关
│       │   └── security/     # M09: 安全与策略
│       ├── config.py
│       ├── logger.py
│       └── main.py
├── model/            # 大模型服务
│   └── src/
│       └── modules/
│           ├── adapter/      # M03: 模型接入
│           └── prompt/       # 提示管理
├── storage/          # 存储服务
│   ├── redis/        # M04: 状态存储
│   └── graph/        # M08: 谱系与关系
├── shared/           # 共享模块
│   └── observability/ # M10: 观测与审计
├── tests/            # 测试
└── docs/             # 文档
```

## 技术栈

- **Python**: >= 3.10
- **Web 框架**: FastAPI
- **数据验证**: Pydantic v2
- **LLM 适配**: OpenAI, Azure, Qwen, 阿里灵积
- **存储**: Redis, Neo4j/ArangoDB
- **日志**: structlog
- **测试**: pytest

## 许可证

[添加许可证信息]

## 贡献

欢迎提交 Issue 和 Pull Request！
