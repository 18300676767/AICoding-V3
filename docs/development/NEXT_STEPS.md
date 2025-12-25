# 下一步工作计划

## ✅ 已完成的工作

### 1. Diff格式规范 ✅
- ✅ 创建了详细的diff格式规范文档：`docs/development/DIFF_FORMAT_SPECIFICATION.md`
- ✅ 更新了 `applyCodeChanges` 工具的参数描述，添加了详细的diff格式要求
- ✅ 更新了 `prompts.yaml` 中的代码输出格式要求，添加了详细的diff格式规范

### 2. 工具测试 ✅
- ✅ 所有20个工具的真实调用测试通过
- ✅ 修复了权限匹配问题
- ✅ 测试脚本完善，可以真实调用编译后的工具代码

## 📋 下一步工作

### 1. 完善提示词加载机制 ⚠️

**问题**：
- 工具定义中有 `promptFile` 字段，但实际使用中，很多LLM驱动工具直接在handler中构建提示词
- 需要统一提示词加载机制，确保所有LLM工具都能正确加载提示词文件

**需要做**：
1. 创建提示词加载工具函数，统一加载 `promptFile` 指定的提示词
2. 更新所有LLM驱动工具，使用统一的提示词加载机制
3. 确保提示词文件中的占位符能正确替换

**相关文件**：
- `local-service/src/modules/tools/builtin/file/readFileSummary.ts` - 有 `promptFile` 但未使用
- `local-service/src/modules/tools/builtin/documentation/generateDocumentation.ts` - 有 `promptFile` 但未使用
- `local-service/src/modules/tools/builtin/analysis/analyzeCodeWithLLM.ts` - 有 `promptFile` 但未使用
- `local-service/src/modules/prompt/promptManager.ts` - 提示词管理器

### 2. 完善任务链构建器 ⚠️

**问题**：
- 任务链构建器已存在，但需要确保在代码生成场景中正确使用 `apply_code_changes` 工具
- 需要确保任务链能正确识别何时需要生成代码，何时需要应用变更

**需要做**：
1. 检查 `buildGenerateChain` 和 `buildModifyChain` 方法，确保包含 `apply_code_changes` 工具
2. 确保任务链能正确传递diff格式要求给LLM
3. 添加任务链执行器，确保任务链能按顺序执行

**相关文件**：
- `local-service/src/modules/tools/chain/taskChainBuilder.ts` - 任务链构建器
- 需要创建任务链执行器

### 3. 在代码生成提示词中明确diff格式要求 ⚠️

**问题**：
- `prompts.yaml` 中已有diff格式要求，但需要确保在所有代码生成场景中都能正确应用
- 需要确保LLM在生成代码时严格遵守diff格式规范

**需要做**：
1. 检查所有代码生成相关的提示词，确保都包含diff格式要求
2. 在系统提示词中明确引用diff格式规范文档
3. 添加diff格式验证，确保LLM生成的diff格式正确

**相关文件**：
- `local-service/prompts/prompts.yaml` - 主提示词文件
- `docs/development/DIFF_FORMAT_SPECIFICATION.md` - diff格式规范

### 4. 创建任务链执行器 📝

**需要做**：
1. 创建 `TaskChainExecutor` 类，负责执行任务链
2. 实现任务依赖解析和执行顺序
3. 实现任务结果传递（前一个任务的结果作为后一个任务的输入）
4. 添加错误处理和回滚机制

**相关文件**：
- `local-service/src/modules/tools/chain/taskChainExecutor.ts` - 需要创建

### 5. 集成任务链到主流程 📝

**需要做**：
1. 在 `server.ts` 的 `/chat` 接口中集成任务链构建和执行
2. 根据用户意图自动构建任务链
3. 执行任务链并返回结果

**相关文件**：
- `local-service/src/server.ts` - 主服务器文件

## 🔍 Diff格式要求的关键位置

### 1. 工具参数描述 ✅
**位置**：`local-service/src/modules/tools/builtin/file/applyCodeChanges.ts`
- ✅ 已更新，包含详细的diff格式要求

### 2. 提示词文件 ✅
**位置**：`local-service/prompts/prompts.yaml`
- ✅ 已更新，包含详细的diff格式规范

### 3. 规范文档 ✅
**位置**：`docs/development/DIFF_FORMAT_SPECIFICATION.md`
- ✅ 已创建，包含完整的diff格式规范

### 4. LLM工具调用时的提示词 ⚠️
**位置**：需要在LLM工具调用时明确要求diff格式
- ⚠️ 需要确保所有代码生成相关的LLM调用都包含diff格式要求
- ⚠️ 需要在 `apply_code_changes` 工具被调用前，确保LLM生成的代码是diff格式

## 📝 实施建议

### 优先级1：完善提示词加载机制
1. 创建统一的提示词加载函数
2. 更新所有LLM工具使用统一的提示词加载
3. 确保提示词文件中的占位符能正确替换

### 优先级2：完善任务链构建器
1. 确保代码生成场景中包含 `apply_code_changes` 工具
2. 在任务链中明确diff格式要求
3. 创建任务链执行器

### 优先级3：集成到主流程
1. 在 `/chat` 接口中集成任务链
2. 根据意图自动构建和执行任务链
3. 返回任务链执行结果

## 🔗 相关文档

- [Diff格式规范](./DIFF_FORMAT_SPECIFICATION.md)
- [工具测试说明](../../test/README.md)
- [三层理解架构](../../extension/docs/三层理解架构完整规划.md)

