@echo off
REM 启动 local-service 服务

echo ========================================
echo 启动 local-service
echo ========================================
echo.

cd ..\..\local-service

echo 检查是否已编译...
if exist dist\server.js (
    echo 使用编译后的版本启动...
    start "local-service" cmd /k "npm start"
) else (
    echo 使用开发模式启动...
    start "local-service" cmd /k "npm run dev"
)

echo.
echo local-service 正在启动中...
echo 请等待服务启动完成（通常需要几秒钟）
echo.
echo 服务地址: http://localhost:3000
echo.
echo 按任意键继续...
pause >nul

