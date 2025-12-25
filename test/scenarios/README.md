# 测试场景框架 - PDCA 方法论

## 概述

这是一个基于 PDCA（Plan-Do-Check-Act）方法论的测试和优化框架，用于测试和优化 local-service 的提示词和工具系统。

## PDCA 流程

### Plan（计划）
- **目标**: 设计测试用例，明确预期输出和评估标准
- **输出**: `calculator_test_cases.json`
- **内容**: 
  - 测试用例定义
  - 预期输出规范
  - 评估标准

### Do（执行）
- **目标**: 通过 API 调用执行测试用例，收集实际输出
- **工具**: `test_runner.js`
- **输出**: `results/test_results_summary.json`
- **流程**:
  1. 读取测试用例
  2. 调用 local-service API (`/chat`)
  3. 收集响应结果
  4. 保存测试结果

### Check（检查）
- **目标**: 评估实际输出与预期输出的差异
- **工具**: `evaluator.js`
- **输出**: `results/evaluation_report.json`
- **评估维度**:
  - Diff 格式符合性
  - 代码质量
  - 功能完整性
  - 工具使用效率

### Act（行动）
- **目标**: 根据评估结果优化提示词和工具
- **输出**: `results/evaluation_report.json` 中的优化建议
- **优化方向**:
  - 提示词优化
  - 工具优化
  - 任务链优化

## 使用方法

### 1. 准备测试用例

编辑 `calculator_test_cases.json`，定义测试用例：

```json
{
  "test_cases": [
    {
      "id": "TC001",
      "name": "创建计算器项目",
      "input": "创建Python计算器项目",
      "expected_output": {
        "files_created": ["calculator.py"]
      }
    }
  ]
}
```

### 2. 执行测试用例

```bash
cd test/scenarios
node test_runner.js
```

这将：
- 读取测试用例
- 调用 local-service API
- 保存结果到 `results/` 目录

**注意**: 确保 local-service 正在运行：
```bash
cd local-service
npm run dev
# 或
npm start
```

### 3. 评估结果

```bash
node evaluator.js
```

这将：
- 读取测试结果
- 评估每个测试用例
- 生成优化建议
- 保存评估报告

### 4. 查看结果

- **测试结果**: `results/test_results_summary.json`
- **评估报告**: `results/evaluation_report.json`
- **单个测试结果**: `results/test_result_TC001.json` 等

## 测试用例结构

每个测试用例包含：

- `id`: 测试用例ID
- `name`: 测试用例名称
- `category`: 类别（GENERATE/MODIFY/ANALYZE/QUERY）
- `input`: 输入提示词
- `expected_output`: 预期输出规范
- `evaluation_criteria`: 评估标准

## 评估标准

### Diff 格式评估
- ✅ 包含 `diff --git` 头部
- ✅ 包含文件路径声明 (`--- a/`, `+++ b/`)
- ✅ 包含 hunk 头部 (`@@ -start,count +start,count @@`)
- ✅ 使用相对路径
- ✅ 使用正斜杠分隔符

### 代码质量评估
- ✅ 包含文档字符串
- ✅ 包含类型提示
- ✅ 包含异常处理
- ✅ 代码结构合理

### 功能完整性评估
- ✅ 预期文件已创建
- ✅ 预期功能已实现
- ✅ 功能实现正确

## 优化建议类型

### 提示词优化
- 格式要求不够明确
- 代码质量要求不够强调
- 功能要求不够详细

### 工具优化
- 工具调用顺序不合理
- 工具参数不准确
- 工具组合不优化

### 任务链优化
- 任务链构建不完整
- 依赖关系处理不当
- 执行顺序不合理

## 示例工作流

```bash
# 1. 编辑测试用例
vim calculator_test_cases.json

# 2. 启动 local-service（如果未运行）
cd ../../local-service
npm run dev

# 3. 执行测试
cd ../../test/scenarios
node test_runner.js

# 4. 评估结果
node evaluator.js

# 5. 查看评估报告
cat results/evaluation_report.json | jq '.optimization_suggestions'

# 6. 根据建议优化提示词和工具
# 编辑 local-service/prompts/prompts.yaml
# 或编辑 local-service/src/modules/tools/...
```

## 注意事项

1. **确保 local-service 运行**: 测试运行器需要 local-service API 可用
2. **Ollama 服务**: 确保 Ollama 服务运行在 `http://127.0.0.1:11434`
3. **工作区路径**: 测试用例中的 `workspace_root` 必须正确
4. **测试间隔**: 测试运行器会在测试用例之间添加1秒延迟，避免API压力过大

## 文件结构

```
test/scenarios/
├── README.md                    # 本文档
├── calculator_test_cases.json   # 测试用例定义（Plan）
├── test_runner.js              # 测试执行器（Do）
├── evaluator.js                # 评估器（Check）
└── results/                     # 结果目录
    ├── test_results_summary.json      # 测试结果汇总
    ├── evaluation_report.json         # 评估报告（Check + Act）
    └── test_result_TC001.json        # 单个测试结果
```

## 下一步

根据评估报告中的优化建议，优化：
1. `local-service/prompts/prompts.yaml` - 提示词优化
2. `local-service/src/modules/tools/chain/taskChainBuilder.ts` - 任务链优化
3. `local-service/src/modules/tools/builtin/` - 工具优化

然后重新运行测试，验证优化效果。

