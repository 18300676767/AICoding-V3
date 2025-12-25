/**
 * 工具可用性测试脚本
 * 测试所有20个工具的基本功能
 */

import * as path from 'path';
import * as fs from 'fs/promises';
import { toolRegistry } from '../local-service/src/modules/tools/registry';
import { registerBuiltinTools } from '../local-service/src/modules/tools/builtin';
import { ToolContext } from '../local-service/src/modules/tools/types';

// 测试工作区根目录
const TEST_WORKSPACE_ROOT = path.resolve(__dirname, '../tests');
const TEST_DIR = path.resolve(__dirname, '../test');

// 创建测试上下文
const createTestContext = (): ToolContext => ({
  workspaceRoot: TEST_WORKSPACE_ROOT,
  sessionId: 'test-session-' + Date.now(),
  traceId: 'test-trace-' + Date.now()
});

// 测试结果
interface TestResult {
  toolName: string;
  success: boolean;
  error?: string;
  duration: number;
}

const results: TestResult[] = [];

// 测试工具
async function testTool(toolName: string, params: any, description: string): Promise<TestResult> {
  const startTime = Date.now();
  console.log(`\n[测试] ${toolName}: ${description}`);
  
  try {
    const tool = toolRegistry.get(toolName);
    if (!tool) {
      throw new Error(`工具 ${toolName} 未找到`);
    }

    const context = createTestContext();
    const result = await tool.handler(params, context);

    const duration = Date.now() - startTime;
    
    if (result.success) {
      console.log(`  ✅ 成功 (${duration}ms)`);
      return { toolName, success: true, duration };
    } else {
      console.log(`  ❌ 失败: ${result.error}`);
      return { toolName, success: false, error: result.error, duration };
    }
  } catch (error: any) {
    const duration = Date.now() - startTime;
    console.log(`  ❌ 异常: ${error.message}`);
    return { toolName, success: false, error: error.message, duration };
  }
}

// 主测试函数
async function runTests() {
  console.log('='.repeat(60));
  console.log('工具可用性测试');
  console.log('='.repeat(60));
  console.log(`测试工作区: ${TEST_WORKSPACE_ROOT}`);
  console.log(`测试脚本目录: ${TEST_DIR}`);

  // 注册所有工具
  registerBuiltinTools();
  console.log(`\n已注册 ${toolRegistry.getAll().length} 个工具`);

  // 确保测试目录存在
  await fs.mkdir(TEST_WORKSPACE_ROOT, { recursive: true });
  await fs.mkdir(TEST_DIR, { recursive: true });

  // 创建测试文件
  const testFile = path.join(TEST_WORKSPACE_ROOT, 'test-file.txt');
  await fs.writeFile(testFile, 'Hello, World!\nThis is a test file.', 'utf-8');

  const testCodeFile = path.join(TEST_WORKSPACE_ROOT, 'test-code.py');
  await fs.writeFile(testCodeFile, `def hello(name):
    return f"Hello, {name}!"

def main():
    print(hello("World"))
`, 'utf-8');

  console.log('\n开始测试...\n');

  // 1. 文件操作工具测试
  console.log('='.repeat(60));
  console.log('文件操作工具测试');
  console.log('='.repeat(60));

  results.push(await testTool('read_file', { filePath: 'test-file.txt' }, '读取文件'));
  results.push(await testTool('list_files', { directory: '.', recursive: false }, '列出文件'));
  results.push(await testTool('search_code', { pattern: 'def', filePath: 'test-code.py' }, '搜索代码'));
  results.push(await testTool('create_file', { filePath: 'test-create.txt', content: 'Created file' }, '创建文件'));
  results.push(await testTool('write_file', { filePath: 'test-write.txt', content: 'Written file', mode: 'overwrite' }, '写入文件'));
  results.push(await testTool('backup_file', { filePath: 'test-file.txt', strategy: 'timestamp' }, '备份文件'));
  results.push(await testTool('read_file_summary', { filePath: 'test-code.py', summaryType: 'code' }, '读取文件概要'));

  // 2. 代码分析工具测试
  console.log('\n' + '='.repeat(60));
  console.log('代码分析工具测试');
  console.log('='.repeat(60));

  results.push(await testTool('analyze_code_structure', { filePath: 'test-code.py' }, '分析代码结构'));

  // 3. 代码图谱工具测试
  console.log('\n' + '='.repeat(60));
  console.log('代码图谱工具测试');
  console.log('='.repeat(60));

  results.push(await testTool('read_dependency_graph', { filePath: 'test-code.py' }, '读取依赖图'));
  results.push(await testTool('read_call_graph', { filePath: 'test-code.py', functionName: 'hello' }, '读取调用图'));

  // 4. 项目结构工具测试
  console.log('\n' + '='.repeat(60));
  console.log('项目结构工具测试');
  console.log('='.repeat(60));

  results.push(await testTool('analyze_project_structure', { maxDepth: 2, includeFiles: true }, '分析项目结构'));

  // 5. 缓存管理工具测试
  console.log('\n' + '='.repeat(60));
  console.log('缓存管理工具测试');
  console.log('='.repeat(60));

  results.push(await testTool('clear_cache', { cacheType: 'all' }, '清除缓存'));

  // 6. 应用代码变更测试
  console.log('\n' + '='.repeat(60));
  console.log('代码变更工具测试');
  console.log('='.repeat(60));

  const testDiff = `diff --git a/test-diff.txt b/test-diff.txt
--- /dev/null
+++ b/test-diff.txt
@@ -0,0 +1,2 @@
+Line 1
+Line 2
`;
  results.push(await testTool('apply_code_changes', {
    changes: [{ filePath: 'test-diff.txt', diff: testDiff, isNewFile: true }],
    dryRun: true
  }, '应用代码变更（预览模式）'));

  // 打印测试结果摘要
  console.log('\n' + '='.repeat(60));
  console.log('测试结果摘要');
  console.log('='.repeat(60));

  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;
  const totalDuration = results.reduce((sum, r) => sum + r.duration, 0);

  console.log(`\n总计: ${results.length} 个测试`);
  console.log(`成功: ${successCount} 个`);
  console.log(`失败: ${failCount} 个`);
  console.log(`总耗时: ${totalDuration}ms`);
  console.log(`平均耗时: ${Math.round(totalDuration / results.length)}ms`);

  if (failCount > 0) {
    console.log('\n失败的测试:');
    results.filter(r => !r.success).forEach(r => {
      console.log(`  - ${r.toolName}: ${r.error}`);
    });
  }

  // 保存测试报告
  const reportPath = path.join(TEST_DIR, 'test-report.json');
  await fs.writeFile(reportPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    summary: {
      total: results.length,
      success: successCount,
      failed: failCount,
      totalDuration
    },
    results
  }, null, 2), 'utf-8');

  console.log(`\n测试报告已保存到: ${reportPath}`);

  return failCount === 0;
}

// 运行测试
if (require.main === module) {
  runTests()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('测试执行失败:', error);
      process.exit(1);
    });
}

export { runTests };

