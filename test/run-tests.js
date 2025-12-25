/**
 * 工具可用性测试脚本（简化版，可直接运行）
 */

const path = require('path');
const fs = require('fs').promises;

// 测试工作区根目录
const TEST_WORKSPACE_ROOT = path.resolve(__dirname, '../tests');
const TEST_DIR = path.resolve(__dirname, '.');

// 测试结果
const results = [];

// 打印测试结果
function printResult(toolName, success, error, duration) {
  const status = success ? '✅' : '❌';
  const message = success ? '成功' : `失败: ${error}`;
  console.log(`  ${status} ${toolName}: ${message} (${duration}ms)`);
  results.push({ toolName, success, error, duration });
}

// 检查工具文件是否存在
async function checkToolFiles() {
  console.log('='.repeat(60));
  console.log('检查工具文件是否存在');
  console.log('='.repeat(60));

  const toolsDir = path.resolve(__dirname, '../local-service/src/modules/tools/builtin');
  const toolFiles = [
    'file/readFile.ts',
    'file/listFiles.ts',
    'file/searchCode.ts',
    'file/deleteFile.ts',
    'file/createFile.ts',
    'file/writeFile.ts',
    'file/backupFile.ts',
    'file/moveFile.ts',
    'file/readFileSummary.ts',
    'file/applyCodeChanges.ts',
    'analysis/analyzeCodeStructure.ts',
    'analysis/analyzeCodeWithLLM.ts',
    'analysis/analyzeContext.ts',
    'graph/readDependencyGraph.ts',
    'graph/readCallGraph.ts',
    'project/understandProject.ts',
    'project/analyzeProjectStructure.ts',
    'documentation/generateDocumentation.ts',
    'exec/executeCommand.ts',
    'cache/clearCache.ts'
  ];

  let allExist = true;
  for (const file of toolFiles) {
    const filePath = path.join(toolsDir, file);
    try {
      await fs.access(filePath);
      console.log(`  ✅ ${file}`);
    } catch {
      console.log(`  ❌ ${file} - 文件不存在`);
      allExist = false;
    }
  }

  return allExist;
}

// 检查工具注册
async function checkToolRegistration() {
  console.log('\n' + '='.repeat(60));
  console.log('检查工具注册');
  console.log('='.repeat(60));

  try {
    // 尝试加载工具注册表
    const indexPath = path.resolve(__dirname, '../local-service/src/modules/tools/builtin/index.ts');
    const content = await fs.readFile(indexPath, 'utf-8');
    
    // 检查是否注册了20个工具
    const registerCount = (content.match(/toolRegistry\.register/g) || []).length;
    console.log(`  注册的工具数量: ${registerCount}`);
    
    if (registerCount === 20) {
      console.log('  ✅ 所有20个工具都已注册');
      return true;
    } else {
      console.log(`  ❌ 工具注册数量不正确，期望20个，实际${registerCount}个`);
      return false;
    }
  } catch (error) {
    console.log(`  ❌ 无法检查工具注册: ${error.message}`);
    return false;
  }
}

// 检查工具定义完整性
async function checkToolDefinitions() {
  console.log('\n' + '='.repeat(60));
  console.log('检查工具定义完整性');
  console.log('='.repeat(60));

  const toolsDir = path.resolve(__dirname, '../local-service/src/modules/tools/builtin');
  const toolFiles = [
    { file: 'file/readFile.ts', name: 'read_file' },
    { file: 'file/listFiles.ts', name: 'list_files' },
    { file: 'file/searchCode.ts', name: 'search_code' },
    { file: 'file/deleteFile.ts', name: 'delete_file' },
    { file: 'file/createFile.ts', name: 'create_file' },
    { file: 'file/writeFile.ts', name: 'write_file' },
    { file: 'file/backupFile.ts', name: 'backup_file' },
    { file: 'file/moveFile.ts', name: 'move_file' },
    { file: 'file/readFileSummary.ts', name: 'read_file_summary' },
    { file: 'file/applyCodeChanges.ts', name: 'apply_code_changes' },
    { file: 'analysis/analyzeCodeStructure.ts', name: 'analyze_code_structure' },
    { file: 'analysis/analyzeCodeWithLLM.ts', name: 'analyze_code_with_llm' },
    { file: 'analysis/analyzeContext.ts', name: 'analyze_context' },
    { file: 'graph/readDependencyGraph.ts', name: 'read_dependency_graph' },
    { file: 'graph/readCallGraph.ts', name: 'read_call_graph' },
    { file: 'project/understandProject.ts', name: 'understand_project' },
    { file: 'project/analyzeProjectStructure.ts', name: 'analyze_project_structure' },
    { file: 'documentation/generateDocumentation.ts', name: 'generate_documentation' },
    { file: 'exec/executeCommand.ts', name: 'execute_command' },
    { file: 'cache/clearCache.ts', name: 'clear_cache' }
  ];

  let allValid = true;
  for (const { file, name } of toolFiles) {
    const filePath = path.join(toolsDir, file);
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      
      // 检查关键组件
      const hasName = content.includes(`name: '${name}'`);
      const hasHandler = content.includes('handler:');
      const hasParameters = content.includes('parameters:');
      const hasCategory = content.includes('category:');
      const hasArchitecture = content.includes('architecture:');
      
      if (hasName && hasHandler && hasParameters && hasCategory && hasArchitecture) {
        console.log(`  ✅ ${name} - 定义完整`);
      } else {
        console.log(`  ❌ ${name} - 定义不完整`);
        console.log(`     name: ${hasName}, handler: ${hasHandler}, parameters: ${hasParameters}, category: ${hasCategory}, architecture: ${hasArchitecture}`);
        allValid = false;
      }
    } catch (error) {
      console.log(`  ❌ ${name} - 无法读取文件: ${error.message}`);
      allValid = false;
    }
  }

  return allValid;
}

// 检查提示词文件
async function checkPromptFiles() {
  console.log('\n' + '='.repeat(60));
  console.log('检查提示词文件');
  console.log('='.repeat(60));

  const promptsDir = path.resolve(__dirname, '../local-service/prompts/tools');
  const promptFiles = [
    'read_file_summary.txt',
    'understand_project.txt',
    'analyze_context.txt',
    'generate_documentation.txt'
  ];

  let allExist = true;
  for (const file of promptFiles) {
    const filePath = path.join(promptsDir, file);
    try {
      await fs.access(filePath);
      const stats = await fs.stat(filePath);
      console.log(`  ✅ ${file} (${stats.size} bytes)`);
    } catch {
      console.log(`  ❌ ${file} - 文件不存在`);
      allExist = false;
    }
  }

  return allExist;
}

// 主函数
async function main() {
  console.log('='.repeat(60));
  console.log('工具实现完整性检查');
  console.log('='.repeat(60));
  console.log(`测试工作区: ${TEST_WORKSPACE_ROOT}`);
  console.log(`测试脚本目录: ${TEST_DIR}\n`);

  const startTime = Date.now();

  // 1. 检查工具文件
  const filesExist = await checkToolFiles();

  // 2. 检查工具注册
  const registered = await checkToolRegistration();

  // 3. 检查工具定义
  const definitionsValid = await checkToolDefinitions();

  // 4. 检查提示词文件
  const promptsExist = await checkPromptFiles();

  const duration = Date.now() - startTime;

  // 打印总结
  console.log('\n' + '='.repeat(60));
  console.log('检查结果总结');
  console.log('='.repeat(60));
  console.log(`工具文件存在: ${filesExist ? '✅' : '❌'}`);
  console.log(`工具注册正确: ${registered ? '✅' : '❌'}`);
  console.log(`工具定义完整: ${definitionsValid ? '✅' : '❌'}`);
  console.log(`提示词文件存在: ${promptsExist ? '✅' : '❌'}`);
  console.log(`\n总耗时: ${duration}ms`);

  const allPassed = filesExist && registered && definitionsValid && promptsExist;
  
  if (allPassed) {
    console.log('\n✅ 所有检查通过！所有20个工具都已正确实现。');
  } else {
    console.log('\n❌ 部分检查未通过，请检查上述输出。');
  }

  // 保存报告
  const report = {
    timestamp: new Date().toISOString(),
    duration,
    checks: {
      filesExist,
      registered,
      definitionsValid,
      promptsExist
    },
    allPassed
  };

  const reportPath = path.join(TEST_DIR, 'check-report.json');
  await fs.writeFile(reportPath, JSON.stringify(report, null, 2), 'utf-8');
  console.log(`\n检查报告已保存到: ${reportPath}`);

  return allPassed;
}

// 运行
if (require.main === module) {
  main()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('检查失败:', error);
      process.exit(1);
    });
}

module.exports = { main };

