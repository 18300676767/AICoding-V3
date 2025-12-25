# 本地服务（Local Service）

## 快速开始

### 安装依赖

```bash
conda activate AICoding
cd local-service
npm install
```

### 开发模式

```bash
npm run dev
```

### 构建

```bash
npm run build
npm start
```

## 接口说明

### 健康检查
- **GET** `/health`
- 返回：`{ status: 'ok', workspaceRoot: '...' }`

### 执行命令
- **POST** `/exec`
- 请求体：参见 `docs/详细设计/本地服务/exec-接口契约.md`

### 文件操作
- **POST** `/fs/preview-diff` - 预览差异
- **POST** `/fs/apply-diff` - 应用差异
- **POST** `/fs/rollback` - 回滚

详细接口文档：参见 `docs/详细设计/本地服务/`

## 配置

通过环境变量配置：
- `PORT`: 服务端口（默认 3001）
- `WORKSPACE_ROOT`: 工作区根目录（默认当前目录）
- `MAX_CONCURRENT`: 最大并发数（默认 2）
- `DEFAULT_TIMEOUT`: 默认超时（默认 300000ms）
