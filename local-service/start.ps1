# 启动本地服务脚本
Write-Host "=== AI Coding 本地服务启动脚本 ===" -ForegroundColor Cyan
Write-Host ""

# 检查 conda 环境
if (-not (Get-Command conda -ErrorAction SilentlyContinue)) {
    Write-Host "❌ Conda 未找到，请先激活 conda 环境" -ForegroundColor Red
    exit 1
}

# 激活 conda 环境
Write-Host "激活 conda 环境: AICoding..." -ForegroundColor Yellow
conda activate AICoding

# 检查依赖
if (-not (Test-Path "node_modules")) {
    Write-Host "安装依赖..." -ForegroundColor Yellow
    npm install
}

# 启动服务
Write-Host ""
Write-Host "启动本地服务..." -ForegroundColor Green
Write-Host "服务地址: http://localhost:3001" -ForegroundColor Cyan
Write-Host "按 Ctrl+C 停止服务" -ForegroundColor Yellow
Write-Host ""

npm run dev

