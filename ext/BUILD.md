# 构建和安装指南

## 一、编译命令

### 1. 编译 TypeScript 扩展代码

```bash
# 在 ext 目录下
cd ext
npm run compile
# 或者
npm run build
```

### 2. 编译 React Webview 应用

```bash
# 在 ext/media/aicoding 目录下
cd ext/media/aicoding
npm install  # 首次需要安装依赖
npm run build  # 生产环境构建
npm run watch  # 开发环境监听模式（自动重新构建）
```

### 3. 完整编译流程（推荐）

```bash
# 1. 编译 React Webview
cd ext/media/aicoding
npm run build

# 2. 编译 TypeScript 扩展
cd ../..
npm run compile

# 3. 打包 VSIX（可选）
npm run package
```

## 二、安装 VS Code 插件

### 方法 1：使用 VSIX 文件安装（推荐）

```bash
# 1. 先打包生成 VSIX 文件
cd ext
npm run package

# 2. 安装 VSIX 文件
code --install-extension aicoding-extension-0.2.0.vsix
```

### 方法 2：开发模式安装（F5 调试）

1. 在 VS Code 中打开 `ext` 目录
2. 按 `F5` 启动调试
3. 会自动打开一个新的 VS Code 窗口（Extension Development Host）
4. 在新窗口中测试插件

### 方法 3：使用命令行安装（开发模式）

```bash
# 在 ext 目录下
cd ext

# 编译扩展
npm run compile

# 编译 React Webview
cd media/aicoding
npm run build
cd ../..

# 使用 code 命令安装（需要先编译）
code --install-extension .
```

## 三、快速开发命令

### 开发模式（自动监听文件变化）

```bash
# 终端 1：监听 React Webview 变化
cd ext/media/aicoding
npm run watch

# 终端 2：监听 TypeScript 扩展变化
cd ext
npm run watch
```

### 一键编译脚本（Windows PowerShell）

创建 `ext/build.ps1`：

```powershell
# 编译 React Webview
Write-Host "Building React Webview..." -ForegroundColor Green
Set-Location media\aicoding
npm run build
Set-Location ..\..

# 编译 TypeScript 扩展
Write-Host "Building TypeScript Extension..." -ForegroundColor Green
npm run compile

Write-Host "Build completed!" -ForegroundColor Green
```

使用：
```powershell
cd ext
.\build.ps1
```

## 四、常见问题

### 1. 插件未更新

- 重新加载 VS Code 窗口：`Ctrl+Shift+P` → `Developer: Reload Window`
- 或者完全关闭并重新打开 VS Code

### 2. React 应用未更新

- 确保运行了 `npm run build` 或 `npm run watch`
- 检查 `ext/media/aicoding/dist/bundle.js` 是否存在
- 重新加载 VS Code 窗口

### 3. 扩展编译错误

- 检查 TypeScript 版本：`npm list typescript`
- 清理并重新编译：`npm run clean && npm run compile`

## 五、完整开发流程

```bash
# 1. 首次设置
cd ext
npm install
cd media/aicoding
npm install

# 2. 开发时（两个终端）
# 终端 1：监听 React 变化
cd ext/media/aicoding
npm run watch

# 终端 2：监听扩展变化
cd ext
npm run watch

# 3. 测试
# 在 VS Code 中按 F5 启动调试

# 4. 打包发布
cd ext
npm run package
```

