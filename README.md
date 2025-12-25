# AutoCoding 项目

## 🚀 快速开始

### 1. 激活 conda 环境

```bash
conda activate AICoding
```

### 2. 启动本地服务

```bash
cd local-service
npm install
npm run dev
```

服务将在 `http://localhost:3001` 启动。

### 3. 开发插件

```bash
cd extension
npm install
npm run watch
```

在 VS Code 中按 `F5` 启动调试。

## 📁 项目结构

```
AutoCoding/
├── extension/          # VS Code 插件
├── local-service/      # 本地代理服务
├── remote-service/     # 远端服务（待实现）
└── shared/             # 共享模块（待实现）
```

## 🎯 最小闭环（M1）

当前实现的最小闭环功能：

1. ✅ **文件写入**：`local-service/src/modules/fs/fs.ts`
   - 预览差异（preview-diff）
   - 应用差异（apply-diff）
   - 回滚（rollback）

2. ✅ **命令执行**：`local-service/src/modules/executor/executor.ts`
   - 执行命令（exec）
   - 超时控制
   - 并发控制

3. ✅ **HTTP 服务器**：`local-service/src/server.ts`
   - RESTful API
   - 健康检查

4. ✅ **插件通信**：`extension/src/communication/local-service.ts`
   - HTTP 客户端
   - 接口封装

5. ✅ **插件 UI**：`extension/src/extension.ts`
   - 命令注册
   - TreeView 基础

## 📝 测试最小闭环

### 测试文件写入

```bash
# 启动本地服务
cd local-service
npm run dev

# 在另一个终端测试
curl -X POST http://localhost:3001/fs/preview-diff \
  -H "Content-Type: application/json" \
  -d '{
    "changes": [{"op":"create","path":"test.txt","content":"Hello"}],
    "traceId":"test-123"
  }'
```

### 测试命令执行

```bash
curl -X POST http://localhost:3001/exec \
  -H "Content-Type: application/json" \
  -d '{
    "cmd":"node",
    "args":["--version"],
    "traceId":"test-456"
  }'
```

## 🔧 开发说明

- **代码规范**：单文件 ≤ 200 行
- **模块解耦**：通过接口契约通信
- **测试要求**：每个模块都要有测试

## 📚 相关文档

- [总体排期规划](../docs/详细设计/总体排期规划.md)
- [接口契约](../docs/详细设计/本地服务/)
- [插件UI设计](../docs/详细设计/前端/插件UI/)
