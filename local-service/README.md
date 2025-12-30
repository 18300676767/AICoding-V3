# Local Service (Python)

本地服务层，作为 VS Code 插件和 Remote Service 之间的桥梁。

## 职责

1. **项目文件操作**：读取、写入、搜索、分析项目文件
2. **代码结构分析**：AST 解析、依赖分析、调用关系提取
3. **本地命令执行**：执行系统命令、脚本
4. **工具执行**：执行各种工具（文件操作、代码分析、验证等）
5. **通信桥梁**：作为 Plugin 和 Remote Service 之间的桥梁

## 快速开始

### 安装

```bash
# 创建虚拟环境
python -m venv venv
source venv/bin/activate  # Linux/Mac
venv\Scripts\activate     # Windows

# 安装依赖
pip install -r requirements.txt
```

### 配置

复制 `.env.example` 为 `.env` 并修改配置：

```bash
cp .env.example .env
```

### 运行

```bash
python start.py
```

服务启动后，访问：
- **健康检查**: http://localhost:3001/health
- **API 文档**: http://localhost:3001/docs

## 项目结构

详细结构请参考 [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md)

## 开发

### 代码规范

- 单文件 ≤ 200 行
- 单模块 ≤ 1000 行
- 使用类型注解
- 遵循 PEP 8

### 测试

```bash
pytest
```

## 技术栈

- Python >= 3.10
- FastAPI
- Pydantic v2
- structlog

