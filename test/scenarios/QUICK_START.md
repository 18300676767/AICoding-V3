# 快速开始 - PDCA 测试流程

## 前置条件

1. **启动 Ollama 服务**
   ```bash
   # 确保 Ollama 运行在 http://127.0.0.1:11434
   # 如果未安装，请先安装 Ollama
   ```

2. **启动 local-service**
   ```bash
   cd E:\open\AutoCoding\local-service
   
   # 方式1: 开发模式（推荐）
   npm run dev
   
   # 方式2: 生产模式（需要先编译）
   npm run build
   npm start
   ```

   服务默认运行在 `http://localhost:3001`

## 运行测试

### 方式1: 使用快速脚本（推荐）

**Windows:**
```bash
cd E:\open\AutoCoding\test\scenarios
run_pdca.bat
```

**Linux/Mac:**
```bash
cd E:\open\AutoCoding\test\scenarios
bash run_pdca.sh
```

### 方式2: 手动执行

**步骤1: 检查服务状态**
```bash
node check_service.js
```

**步骤2: 执行测试用例 (Do)**
```bash
node test_runner.js
```

**步骤3: 评估结果 (Check)**
```bash
node evaluator.js
```

## 查看结果

- **测试结果**: `results/test_results_summary.json`
- **评估报告**: `results/evaluation_report.json`
- **单个测试结果**: `results/test_result_TC001.json` 等

## 根据评估结果优化 (Act)

查看评估报告中的优化建议：
```bash
# 使用 jq 查看（如果已安装）
cat results/evaluation_report.json | jq '.optimization_suggestions'

# 或直接打开文件查看
```

根据建议优化：
1. **提示词优化**: 编辑 `local-service/prompts/prompts.yaml`
2. **工具优化**: 编辑 `local-service/src/modules/tools/`
3. **任务链优化**: 编辑 `local-service/src/modules/tools/chain/`

## 常见问题

### Q: 连接被拒绝
**A**: 确保 local-service 正在运行
```bash
node check_service.js
```

### Q: 端口错误
**A**: 默认端口是 3001，可通过环境变量修改：
```bash
set PORT=3000  # Windows
export PORT=3000  # Linux/Mac
node test_runner.js
```

### Q: Ollama 服务不可用
**A**: 确保 Ollama 运行在 http://127.0.0.1:11434

### Q: 测试用例执行失败
**A**: 检查：
1. local-service 日志输出
2. Ollama 服务状态
3. 工作区路径是否正确

## 测试流程说明

```
Plan (计划)
  ↓
  calculator_test_cases.json - 定义测试用例和预期输出
  ↓
Do (执行)
  ↓
  test_runner.js - 调用 API 执行测试用例
  ↓
  results/test_results_summary.json - 保存测试结果
  ↓
Check (检查)
  ↓
  evaluator.js - 评估结果，生成报告
  ↓
  results/evaluation_report.json - 评估报告和优化建议
  ↓
Act (行动)
  ↓
  根据优化建议改进提示词和工具
  ↓
  重新运行测试，验证改进效果
```

