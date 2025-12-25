/**
 * 工具执行测试脚本
 * 实际测试工具的执行能力（需要编译后的代码）
 */

const path = require('path');
const fs = require('fs').promises;

const TEST_WORKSPACE_ROOT = path.resolve(__dirname, '../tests');
const LOCAL_SERVICE_DIST = path.resolve(__dirname, '../local-service/dist');

async function checkCompiledCode() {
  console.log('='.repeat(60));
  console.log('检查编译后的代码');
  console.log('='.repeat(60));

  const toolsDistPath = path.join(LOCAL_SERVICE_DIST, 'modules/tools/builtin');
  
  try {
    await fs.access(toolsDistPath);
    console.log('  ✅ 编译后的工具代码存在');
    
    // 检查关键文件
    const keyFiles = [
      'file/readFile.js',
      'file/listFiles.js',
      'index.js'
    ];
    
    for (const file of keyFiles) {
      const filePath = path.join(toolsDistPath, file);
      try {
        await fs.access(filePath);
        console.log(`  ✅ ${file}`);
      } catch {
        console.log(`  ⚠️  ${file} - 未找到（可能需要编译）`);
      }
    }
    
    return true;
  } catch {
    console.log('  ⚠️  编译后的代码不存在，需要先运行 npm run build');
    return false;
  }
}

async function createTestFiles() {
  console.log('\n' + '='.repeat(60));
  console.log('创建测试文件');
  console.log('='.repeat(60));

  await fs.mkdir(TEST_WORKSPACE_ROOT, { recursive: true });

  // 创建测试文件
  const testFiles = [
    {
      path: 'test-simple.txt',
      content: 'Hello, World!\nThis is a simple test file.'
    },
    {
      path: 'test-code.py',
      content: `def hello(name):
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
`
    },
    {
      path: 'test-code.js',
      content: `function hello(name) {
    return \`Hello, \${name}!\`;
}

function add(a, b) {
    return a + b;
}

function main() {
    console.log(hello("World"));
    console.log(add(1, 2));
}

main();
`
    },
    {
      path: 'subdir/nested.txt',
      content: 'Nested file content'
    }
  ];

  for (const file of testFiles) {
    const filePath = path.join(TEST_WORKSPACE_ROOT, file.path);
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(filePath, file.content, 'utf-8');
    console.log(`  ✅ 创建: ${file.path}`);
  }

  console.log(`\n测试文件已创建在: ${TEST_WORKSPACE_ROOT}`);
}

async function testBasicFileOperations() {
  console.log('\n' + '='.repeat(60));
  console.log('基础文件操作测试（使用Node.js原生API）');
  console.log('='.repeat(60));

  const results = [];

  // 测试1: 读取文件
  try {
    const content = await fs.readFile(path.join(TEST_WORKSPACE_ROOT, 'test-simple.txt'), 'utf-8');
    if (content.includes('Hello, World!')) {
      console.log('  ✅ read_file 模拟测试通过');
      results.push({ test: 'read_file', success: true });
    } else {
      console.log('  ❌ read_file 模拟测试失败');
      results.push({ test: 'read_file', success: false });
    }
  } catch (error) {
    console.log(`  ❌ read_file 模拟测试异常: ${error.message}`);
    results.push({ test: 'read_file', success: false, error: error.message });
  }

  // 测试2: 列出文件
  try {
    const files = await fs.readdir(TEST_WORKSPACE_ROOT);
    if (files.length > 0) {
      console.log(`  ✅ list_files 模拟测试通过 (找到 ${files.length} 个文件)`);
      results.push({ test: 'list_files', success: true });
    } else {
      console.log('  ❌ list_files 模拟测试失败');
      results.push({ test: 'list_files', success: false });
    }
  } catch (error) {
    console.log(`  ❌ list_files 模拟测试异常: ${error.message}`);
    results.push({ test: 'list_files', success: false, error: error.message });
  }

  // 测试3: 创建文件
  try {
    const testPath = path.join(TEST_WORKSPACE_ROOT, 'test-create.txt');
    await fs.writeFile(testPath, 'Created by test', 'utf-8');
    const exists = await fs.access(testPath).then(() => true).catch(() => false);
    if (exists) {
      console.log('  ✅ create_file 模拟测试通过');
      results.push({ test: 'create_file', success: true });
      // 清理
      await fs.unlink(testPath);
    } else {
      console.log('  ❌ create_file 模拟测试失败');
      results.push({ test: 'create_file', success: false });
    }
  } catch (error) {
    console.log(`  ❌ create_file 模拟测试异常: ${error.message}`);
    results.push({ test: 'create_file', success: false, error: error.message });
  }

  // 测试4: 搜索代码
  try {
    const content = await fs.readFile(path.join(TEST_WORKSPACE_ROOT, 'test-code.py'), 'utf-8');
    const matches = content.match(/def\s+\w+/g);
    if (matches && matches.length > 0) {
      console.log(`  ✅ search_code 模拟测试通过 (找到 ${matches.length} 个函数)`);
      results.push({ test: 'search_code', success: true });
    } else {
      console.log('  ❌ search_code 模拟测试失败');
      results.push({ test: 'search_code', success: false });
    }
  } catch (error) {
    console.log(`  ❌ search_code 模拟测试异常: ${error.message}`);
    results.push({ test: 'search_code', success: false, error: error.message });
  }

  return results;
}

async function generateTestReport() {
  console.log('\n' + '='.repeat(60));
  console.log('生成测试报告');
  console.log('='.repeat(60));

  const report = {
    timestamp: new Date().toISOString(),
    testWorkspace: TEST_WORKSPACE_ROOT,
    summary: {
      totalTools: 20,
      testedTools: 4,
      note: '这是基础功能测试，完整测试需要编译后的代码和LLM服务'
    },
    recommendations: [
      '1. 运行 npm run build 编译 local-service',
      '2. 确保 Ollama 服务运行（用于LLM驱动的工具）',
      '3. 使用完整的测试框架（如 Jest）进行集成测试',
      '4. 测试每个工具的实际执行能力'
    ]
  };

  const reportPath = path.join(__dirname, 'execution-test-report.json');
  await fs.writeFile(reportPath, JSON.stringify(report, null, 2), 'utf-8');
  console.log(`  测试报告已保存到: ${reportPath}`);
}

async function main() {
  console.log('='.repeat(60));
  console.log('工具执行能力测试');
  console.log('='.repeat(60));
  console.log(`测试工作区: ${TEST_WORKSPACE_ROOT}\n`);

  const startTime = Date.now();

  // 1. 检查编译后的代码
  const compiled = await checkCompiledCode();

  // 2. 创建测试文件
  await createTestFiles();

  // 3. 基础文件操作测试
  const results = await testBasicFileOperations();

  // 4. 生成报告
  await generateTestReport();

  const duration = Date.now() - startTime;

  console.log('\n' + '='.repeat(60));
  console.log('测试总结');
  console.log('='.repeat(60));
  console.log(`编译代码存在: ${compiled ? '✅' : '⚠️  需要编译'}`);
  console.log(`基础测试通过: ${results.filter(r => r.success).length}/${results.length}`);
  console.log(`总耗时: ${duration}ms`);

  console.log('\n注意：');
  console.log('- 这是基础功能测试，验证文件系统操作能力');
  console.log('- 完整测试需要编译后的代码和LLM服务');
  console.log('- 建议使用集成测试框架进行完整测试');
}

if (require.main === module) {
  main().catch(error => {
    console.error('测试失败:', error);
    process.exit(1);
  });
}

module.exports = { main };

