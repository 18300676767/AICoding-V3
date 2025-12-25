@echo off
REM PDCA 测试流程快速启动脚本

echo ========================================
echo PDCA 测试流程
echo ========================================
echo.

REM 检查 local-service 是否运行
echo [1/3] 检查 local-service 状态...
curl -s http://localhost:3000/health >nul 2>&1
if %errorlevel% neq 0 (
    echo 警告: local-service 可能未运行
    echo 请先启动: cd ..\..\local-service ^&^& npm run dev
    echo.
    pause
    exit /b 1
)
echo ✓ local-service 正在运行
echo.

REM 执行测试用例
echo [2/3] 执行测试用例 (Do)...
node test_runner.js
if %errorlevel% neq 0 (
    echo 测试执行失败
    pause
    exit /b 1
)
echo.

REM 评估结果
echo [3/3] 评估测试结果 (Check)...
node evaluator.js
if %errorlevel% neq 0 (
    echo 评估失败
    pause
    exit /b 1
)
echo.

echo ========================================
echo PDCA 流程完成！
echo ========================================
echo.
echo 查看结果:
echo   - 测试结果: results\test_results_summary.json
echo   - 评估报告: results\evaluation_report.json
echo.
echo 下一步 (Act):
echo   根据评估报告中的优化建议，优化提示词和工具
echo.

pause

