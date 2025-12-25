# 工具测试说明

## 测试目录结构

```
test/
├── README.md                    # 本文件
├── tool-review.md              # 工具实现完整性检查报告
├── run-tests.js                # 工具完整性检查脚本
├── test-tool-execution.js     # 工具执行能力测试脚本
├── test-tools.ts              # TypeScript测试脚本（需要编译）
├── check-report.json          # 完整性检查报告
└── execution-test-report.json  # 执行测试报告
```

## 测试文件说明

### 1. run-tests.js
**用途**: 检查所有20个工具的实现完整性

**检查项**:
- ✅ 工具文件是否存在
- ✅ 工具是否正确注册（20个）
- ✅ 工具定义是否完整（name, handler, parameters, category, architecture）
- ✅ 提示词文件是否存在（LLM驱动工具）

**运行方式**:
```bash
cd test
node run-tests.js
```

### 2. test-tool-execution.js
**用途**: 测试工具的实际执行能力（基础功能）

**测试项**:
- 文件读取
- 文件列表
- 文件创建
- 代码搜索

**运行方式**:
```bash
cd test
node test-tool-execution.js
```

### 3. test-tools.ts
**用途**: 完整的工具功能测试（需要编译后的代码）

**要求**:
- 需要先编译 local-service (`npm run build`)
- 需要 Ollama 服务运行（用于LLM驱动的工具）

**运行方式**:
```bash
cd test
npm install
npm run test
```

## 测试工作区

测试文件位于: `E:\open\AutoCoding\tests\*`

测试脚本会自动创建以下测试文件：
- `test-simple.txt` - 简单文本文件
- `test-code.py` - Python代码文件
- `test-code.js` - JavaScript代码文件
- `subdir/nested.txt` - 嵌套目录文件

## 工具列表（20个）

### 文件操作工具（10个）
1. `read_file` - 读取文件
2. `list_files` - 列出文件
3. `search_code` - 搜索代码
4. `delete_file` - 删除文件
5. `create_file` - 创建文件
6. `write_file` - 写入文件
7. `backup_file` - 备份文件
8. `move_file` - 移动文件
9. `read_file_summary` - 读取文件概要（LLM驱动）
10. `apply_code_changes` - 应用代码变更

### 代码分析工具（3个）
11. `analyze_code_structure` - 分析代码结构
12. `analyze_code_with_llm` - LLM深度代码分析（LLM驱动）
13. `analyze_context` - 上下文分析（LLM驱动）

### 代码图谱工具（2个）
14. `read_dependency_graph` - 读取依赖图
15. `read_call_graph` - 读取调用图

### 项目理解工具（2个）
16. `understand_project` - 项目理解（LLM驱动）
17. `analyze_project_structure` - 分析项目结构

### 文档生成工具（1个）
18. `generate_documentation` - 生成文档（LLM驱动）

### 命令执行工具（1个）
19. `execute_command` - 执行命令

### 缓存管理工具（1个）
20. `clear_cache` - 清除缓存

## 测试结果

### 完整性检查结果
✅ 所有20个工具都已正确实现
- ✅ 工具文件存在
- ✅ 工具注册正确
- ✅ 工具定义完整
- ✅ 提示词文件存在

### 执行测试结果
⚠️ 基础功能测试通过，完整测试需要：
- 编译后的代码
- LLM服务（Ollama）
- 集成测试框架

## 下一步

1. **编译代码**: `cd local-service && npm run build`
2. **启动Ollama**: 确保 Ollama 服务运行在 `http://127.0.0.1:11434`
3. **运行完整测试**: `cd test && npm run test`
4. **查看测试报告**: 检查 `check-report.json` 和 `execution-test-report.json`

