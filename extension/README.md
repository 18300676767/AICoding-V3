# VS Code 插件（Extension）

## 快速开始

### 安装依赖

```bash
conda activate AICoding
cd extension
npm install
```

### 开发模式

```bash
npm run watch
```

在 VS Code 中按 `F5` 启动调试。

### 构建

```bash
npm run compile
```

## 命令

- `aicoding.openPanel` - 打开 AI Coding 面板
- `aicoding.previewDiff` - 预览变更
- `aicoding.applyDiff` - 应用变更
- `aicoding.runBuild` - 运行构建
- `aicoding.rollback` - 回滚

## 配置

确保本地服务已启动（默认 `http://localhost:3001`）

## 开发说明

- 使用 TypeScript
- 遵循 VS Code Extension API
- 单文件 ≤ 200 行
- 模块解耦
