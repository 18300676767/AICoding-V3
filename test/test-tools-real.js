/**
 * 真实工具测试脚本
 * 真正调用编译后的工具代码，测试所有20个工具
 */

const path = require('path');
const fs = require('fs').promises;
const http = require('http');

const TEST_WORKSPACE_ROOT = path.resolve(__dirname, '../tests');
const LOCAL_SERVICE_DIST = path.resolve(__dirname, '../local-service/dist');

// 测试结果
const testResults = [];

// 检查Ollama服务是否可用
async function checkOllamaService() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:11434/api/tags', { timeout: 2000 }, (res) => {
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

// 加载编译后的工具代码
async function loadTools() {
  try {
    // 检查编译后的代码是否存在
    const indexPath = path.join(LOCAL_SERVICE_DIST, 'modules/tools/builtin/index.js');
    await fs.access(indexPath);
    
    // 动态加载编译后的代码
    // 注意：需要设置NODE_PATH或使用绝对路径
    const toolsModule = require(path.resolve(LOCAL_SERVICE_DIST, 'modules/tools/builtin/index.js'));
    const registryModule = require(path.resolve(LOCAL_SERVICE_DIST, 'modules/tools/registry.js'));
    const executorModule = require(path.resolve(LOCAL_SERVICE_DIST, 'modules/tools/executor/executor.js'));
    
    return {
      registerBuiltinTools: toolsModule.registerBuiltinTools,
      toolRegistry: registryModule.toolRegistry,
      toolExecutor: executorModule.toolExecutor
    };
  } catch (error) {
    console.error('❌ 无法加载编译后的工具代码:', error.message);
    console.error('   请先运行: cd local-service && npm run build');
    return null;
  }
}

// 打印工具调用日志
function logToolCall(toolName, params, result, duration, isLLM = false, ollamaAvailable = false) {
  console.log('\n' + '='.repeat(80));
  console.log(`工具: ${toolName}${isLLM ? ' (LLM驱动)' : ''}`);
  console.log('='.repeat(80));
  
  console.log('\n📥 输入参数:');
  console.log(JSON.stringify(params, null, 2));
  
  console.log('\n📤 输出结果:');
  if (result.success) {
    console.log('✅ 成功');
    if (result.data) {
      // 限制输出长度
      const dataStr = JSON.stringify(result.data, null, 2);
      if (dataStr.length > 1000) {
        console.log('数据:', dataStr.substring(0, 1000) + '\n... (数据已截断)');
      } else {
        console.log('数据:', dataStr);
      }
    }
    if (result.metadata) {
      console.log('元数据:', JSON.stringify(result.metadata, null, 2));
    }
  } else {
    console.log('❌ 失败');
    console.log('错误:', result.error);
    if (isLLM && !ollamaAvailable) {
      console.log('⚠️  注意: LLM工具需要Ollama服务运行');
    }
  }
  
  console.log(`\n⏱️  耗时: ${duration}ms`);
  console.log('='.repeat(80));
  
  testResults.push({
    toolName,
    params,
    result,
    duration,
    isLLM,
    ollamaAvailable,
    timestamp: new Date().toISOString()
  });
}

// 测试工具（真实调用）
async function testToolReal(toolName, params, description, tools, context, isLLM = false, ollamaAvailable = false) {
  const startTime = Date.now();
  
  console.log(`\n🔧 [${new Date().toLocaleTimeString()}] 开始测试: ${toolName}${isLLM ? ' (LLM驱动)' : ''}`);
  console.log(`   描述: ${description}`);
  
  try {
    if (!tools) {
      throw new Error('工具未加载');
    }

    // 检查工具是否存在
    if (!tools.toolRegistry.has(toolName)) {
      throw new Error(`工具 ${toolName} 未注册`);
    }

    // 执行工具
    const result = await tools.toolExecutor.execute(toolName, params, context);
    
    const duration = Date.now() - startTime;
    logToolCall(toolName, params, result, duration, isLLM, ollamaAvailable);
    
    return result.success;
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorResult = {
      success: false,
      error: error.message,
      stack: error.stack
    };
    logToolCall(toolName, params, errorResult, duration, isLLM, ollamaAvailable);
    return false;
  }
}

// 主测试函数
async function runRealTests() {
  console.log('='.repeat(80));
  console.log('真实工具测试 - 调用编译后的工具代码');
  console.log('='.repeat(80));
  console.log(`测试工作区: ${TEST_WORKSPACE_ROOT}`);
  console.log(`编译代码目录: ${LOCAL_SERVICE_DIST}`);
  console.log(`开始时间: ${new Date().toLocaleString()}\n`);

  // 检查编译后的代码
  const tools = await loadTools();
  if (!tools) {
    console.log('\n❌ 无法继续测试，请先编译代码');
    process.exit(1);
  }

  // 注册所有工具
  console.log('📦 注册所有工具...');
  try {
    tools.registerBuiltinTools();
    const toolCount = tools.toolRegistry.size();
    console.log(`✅ 已注册 ${toolCount} 个工具\n`);
    
    if (toolCount !== 20) {
      console.log(`⚠️  警告: 期望20个工具，实际注册${toolCount}个`);
    }
  } catch (error) {
    console.error('❌ 注册工具失败:', error.message);
    process.exit(1);
  }

  // 检查Ollama服务
  console.log('🔍 检查Ollama服务...');
  const ollamaAvailable = await checkOllamaService();
  console.log(ollamaAvailable ? '✅ Ollama服务可用' : '⚠️  Ollama服务不可用（LLM工具将失败）\n');

  // 确保测试目录存在
  await fs.mkdir(TEST_WORKSPACE_ROOT, { recursive: true });
  
  // 创建测试文件
  const testCodeFile = path.join(TEST_WORKSPACE_ROOT, 'test-code.py');
  await fs.writeFile(testCodeFile, `def hello(name):
    """Say hello to someone."""
    return f"Hello, {name}!"

def add(a, b):
    """Add two numbers."""
    return a + b

def main():
    print(hello("World"))
    print(add(1, 2))

if __name__ == "__main__":
    main()
`, 'utf-8');

  const testSimpleFile = path.join(TEST_WORKSPACE_ROOT, 'test-simple.txt');
  await fs.writeFile(testSimpleFile, 'Hello, World!\nThis is a simple test file.\nLine 3', 'utf-8');

  const testJsFile = path.join(TEST_WORKSPACE_ROOT, 'test-code.js');
  await fs.writeFile(testJsFile, `function hello(name) {
    return \`Hello, \${name}!\`;
}

function add(a, b) {
    return a + b;
}

hello("World");
`, 'utf-8');

  console.log('✅ 测试文件已创建\n');

  // 创建测试上下文
  const context = {
    workspaceRoot: TEST_WORKSPACE_ROOT,
    sessionId: 'test-session-' + Date.now(),
    traceId: 'test-trace-' + Date.now()
  };

  // 测试所有20个工具
  console.log('='.repeat(80));
  console.log('开始测试所有20个工具');
  console.log('='.repeat(80));

  // 1. 文件操作工具（10个）
  await testToolReal('read_file', { filePath: 'test-simple.txt' }, '读取文件', tools, context);
  await testToolReal('list_files', { directory: '.', recursive: false }, '列出文件', tools, context);
  await testToolReal('search_code', { filePath: 'test-code.py', pattern: 'def' }, '搜索代码', tools, context);
  await testToolReal('create_file', { filePath: 'test-create-real.txt', content: 'Created by real test' }, '创建文件', tools, context);
  await testToolReal('write_file', { filePath: 'test-write-real.txt', content: 'Written content', mode: 'overwrite' }, '写入文件（覆盖）', tools, context);
  await testToolReal('write_file', { filePath: 'test-write-real.txt', content: '\nAppended', mode: 'append' }, '写入文件（追加）', tools, context);
  await testToolReal('backup_file', { filePath: 'test-simple.txt', strategy: 'timestamp' }, '备份文件', tools, context);
  await testToolReal('move_file', { sourcePath: 'test-create-real.txt', targetPath: 'test-moved.txt' }, '移动文件', tools, context);
  await testToolReal('read_file_summary', { filePath: 'test-code.py', summaryType: 'code' }, '读取文件概要（LLM）', tools, context, true, ollamaAvailable);
  await testToolReal('apply_code_changes', {
    changes: [{
      filePath: 'test-diff.txt',
      diff: `diff --git a/test-diff.txt b/test-diff.txt
--- /dev/null
+++ b/test-diff.txt
@@ -0,0 +1,2 @@
+Line 1
+Line 2
`,
      isNewFile: true
    }],
    dryRun: true
  }, '应用代码变更（预览）', tools, context);

  // 2. 代码分析工具（3个）
  await testToolReal('analyze_code_structure', { filePath: 'test-code.py' }, '分析代码结构', tools, context);
  await testToolReal('analyze_code_with_llm', { filePath: 'test-code.py', analysisType: 'purpose' }, 'LLM深度代码分析', tools, context, true, ollamaAvailable);
  await testToolReal('analyze_context', {
    conversationHistory: [
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there!' }
    ],
    analysisType: 'topic'
  }, '上下文分析（LLM）', tools, context, true, ollamaAvailable);

  // 3. 代码图谱工具（2个）
  await testToolReal('read_dependency_graph', { filePath: 'test-code.py' }, '读取依赖图', tools, context);
  await testToolReal('read_call_graph', { filePath: 'test-code.py', functionName: 'hello' }, '读取调用图', tools, context);

  // 4. 项目理解工具（2个）
  await testToolReal('understand_project', { depth: 2 }, '项目理解（LLM）', tools, context, true, ollamaAvailable);
  await testToolReal('analyze_project_structure', { maxDepth: 2, includeFiles: true }, '分析项目结构', tools, context);

  // 5. 文档生成工具（1个）
  await testToolReal('generate_documentation', { docType: 'readme' }, '生成文档（LLM）', tools, context, true, ollamaAvailable);

  // 6. 命令执行工具（1个）
  await testToolReal('execute_command', { command: 'echo', args: ['Hello from test'] }, '执行命令', tools, context);

  // 7. 缓存管理工具（1个）
  await testToolReal('clear_cache', { cacheType: 'all' }, '清除缓存', tools, context);

  // 8. 删除文件工具（测试最后执行）
  await testToolReal('delete_file', { filePath: 'test-moved.txt', confirm: true }, '删除文件', tools, context);

  // 打印总结
  console.log('\n' + '='.repeat(80));
  console.log('测试总结');
  console.log('='.repeat(80));
  
  const successCount = testResults.filter(r => r.result.success).length;
  const failCount = testResults.filter(r => !r.result.success).length;
  const llmTools = testResults.filter(r => r.isLLM);
  const llmSuccessCount = llmTools.filter(r => r.result.success).length;
  const totalDuration = testResults.reduce((sum, r) => sum + r.duration, 0);
  
  console.log(`\n总计: ${testResults.length} 个测试`);
  console.log(`成功: ${successCount} 个`);
  console.log(`失败: ${failCount} 个`);
  console.log(`\nLLM工具: ${llmTools.length} 个`);
  console.log(`LLM工具成功: ${llmSuccessCount} 个`);
  if (!ollamaAvailable && llmTools.length > 0) {
    console.log(`⚠️  LLM工具需要Ollama服务运行`);
  }
  console.log(`\n总耗时: ${totalDuration}ms`);
  console.log(`平均耗时: ${Math.round(totalDuration / testResults.length)}ms`);

  // 保存详细报告
  const reportPath = path.join(__dirname, 'real-test-report.json');
  await fs.writeFile(reportPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    ollamaAvailable,
    summary: {
      total: testResults.length,
      success: successCount,
      failed: failCount,
      llmTools: llmTools.length,
      llmSuccess: llmSuccessCount,
      totalDuration
    },
    results: testResults
  }, null, 2), 'utf-8');

  console.log(`\n📄 详细测试报告已保存到: ${reportPath}`);
  console.log(`   包含所有工具的输入输出日志`);

  return failCount === 0;
}

// 运行测试
if (require.main === module) {
  runRealTests()
    .then(success => {
      console.log(success ? '\n✅ 所有测试通过' : '\n⚠️  部分测试失败');
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('\n❌ 测试执行失败:', error);
      process.exit(1);
    });
}

module.exports = { runRealTests };

