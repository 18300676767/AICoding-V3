# 最小闭环测试脚本（PowerShell）

Write-Host "=== 测试本地服务最小闭环 ===" -ForegroundColor Green

# 1. 健康检查
Write-Host "`n1. 健康检查..." -ForegroundColor Cyan
$health = Invoke-RestMethod -Uri "http://localhost:3001/health" -Method Get
$health | ConvertTo-Json

# 2. 预览差异
Write-Host "`n2. 预览差异..." -ForegroundColor Cyan
$previewBody = @{
    changes = @(
        @{
            op = "create"
            path = "test.txt"
            content = "Hello, AI Coding!"
        }
    )
    traceId = "test-123"
} | ConvertTo-Json

$preview = Invoke-RestMethod -Uri "http://localhost:3001/fs/preview-diff" -Method Post -Body $previewBody -ContentType "application/json"
$preview | ConvertTo-Json -Depth 10

# 3. 应用差异
Write-Host "`n3. 应用差异..." -ForegroundColor Cyan
$applyBody = @{
    changes = @(
        @{
            op = "create"
            path = "test.txt"
            content = "Hello, AI Coding!"
        }
    )
    atomic = $true
    createSnapshot = $true
    traceId = "test-456"
} | ConvertTo-Json

$apply = Invoke-RestMethod -Uri "http://localhost:3001/fs/apply-diff" -Method Post -Body $applyBody -ContentType "application/json"
$apply | ConvertTo-Json -Depth 10

# 4. 执行命令
Write-Host "`n4. 执行命令..." -ForegroundColor Cyan
$execBody = @{
    cmd = "node"
    args = @("--version")
    traceId = "test-789"
} | ConvertTo-Json

$exec = Invoke-RestMethod -Uri "http://localhost:3001/exec" -Method Post -Body $execBody -ContentType "application/json"
$exec | ConvertTo-Json -Depth 10

Write-Host "`n=== 测试完成 ===" -ForegroundColor Green

