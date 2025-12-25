/**
 * 测试运行器
 * 通过 local-service API 执行测试用例
 */

const http = require('http');
const fs = require('fs').promises;
const path = require('path');

// 默认端口是 3001，可以通过环境变量 PORT 覆盖
const LOCAL_SERVICE_PORT = process.env.PORT || 3001;
const LOCAL_SERVICE_URL = `http://localhost:${LOCAL_SERVICE_PORT}`;
const TEST_CASES_FILE = path.join(__dirname, 'calculator_test_cases.json');
const RESULTS_DIR = path.join(__dirname, 'results');

// 确保结果目录存在
async function ensureResultsDir() {
  try {
    await fs.mkdir(RESULTS_DIR, { recursive: true });
  } catch (error) {
    console.error('创建结果目录失败:', error.message);
  }
}

// 调用 local-service API
async function callChatAPI(testCase, workspaceRoot) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      message: testCase.input,
      workspaceRoot: workspaceRoot,
      model: undefined, // 使用默认模型
      traceId: `test-${testCase.id}-${Date.now()}`
    });

    const options = {
      hostname: 'localhost',
      port: LOCAL_SERVICE_PORT,
      path: '/chat',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = http.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          resolve(response);
        } catch (error) {
          reject(new Error(`解析响应失败: ${error.message}`));
        }
      });
    });

    req.on('error', (error) => {
      if (error.code === 'ECONNREFUSED') {
        reject(new Error(`无法连接到 local-service (http://localhost:3000)。请确保服务已启动: cd ../../local-service && npm run dev`));
      } else {
        reject(error);
      }
    });

    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error('请求超时（30秒）。请检查 local-service 是否正常运行。'));
    });

    req.write(postData);
    req.end();
  });
}

// 执行单个测试用例
async function runTestCase(testCase, workspaceRoot) {
  console.log(`\n${'='.repeat(80)}`);
  console.log(`执行测试用例: ${testCase.id} - ${testCase.name}`);
  console.log(`${'='.repeat(80)}`);
  console.log(`输入: ${testCase.input}`);
  console.log(`类别: ${testCase.category}`);
  console.log(`\n正在调用 API...`);

  const startTime = Date.now();

  try {
    const response = await callChatAPI(testCase, workspaceRoot);
    const duration = Date.now() - startTime;

    console.log(`\n✅ API 调用成功 (耗时: ${duration}ms)`);
    console.log(`响应长度: ${response.message?.length || 0} 字符`);

    return {
      testCaseId: testCase.id,
      testCaseName: testCase.name,
      category: testCase.category,
      input: testCase.input,
      expectedOutput: testCase.expected_output,
      actualOutput: {
        response: response.message || '',
        model: response.model || 'unknown',
        traceId: response.traceId || 'unknown',
        duration: duration,
        evalCount: response.evalCount || 0,
        promptEvalCount: response.promptEvalCount || 0
      },
      timestamp: new Date().toISOString(),
      success: true
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`\n❌ API 调用失败: ${error.message}`);

    return {
      testCaseId: testCase.id,
      testCaseName: testCase.name,
      category: testCase.category,
      input: testCase.input,
      expectedOutput: testCase.expected_output,
      actualOutput: {
        error: error.message
      },
      timestamp: new Date().toISOString(),
      success: false,
      duration: duration
    };
  }
}

// 执行所有测试用例
async function runAllTestCases() {
  console.log('='.repeat(80));
  console.log('开始执行测试用例');
  console.log('='.repeat(80));

  await ensureResultsDir();

  // 读取测试用例
  let testCasesData;
  try {
    const content = await fs.readFile(TEST_CASES_FILE, 'utf-8');
    testCasesData = JSON.parse(content);
  } catch (error) {
    console.error(`读取测试用例文件失败: ${error.message}`);
    process.exit(1);
  }

  const { test_cases, workspace_root } = testCasesData;
  const results = [];

  console.log(`\n工作区根目录: ${workspace_root}`);
  console.log(`测试用例数量: ${test_cases.length}\n`);

  // 逐个执行测试用例
  for (let i = 0; i < test_cases.length; i++) {
    const testCase = test_cases[i];
    console.log(`\n进度: ${i + 1}/${test_cases.length}`);

    const result = await runTestCase(testCase, workspace_root);
    results.push(result);

    // 保存中间结果
    const resultFile = path.join(RESULTS_DIR, `test_result_${testCase.id}.json`);
    await fs.writeFile(resultFile, JSON.stringify(result, null, 2), 'utf-8');

    // 短暂延迟，避免API压力过大
    if (i < test_cases.length - 1) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  // 保存汇总结果
  const summary = {
    project_name: testCasesData.project_name,
    workspace_root: workspace_root,
    total_cases: test_cases.length,
    success_count: results.filter(r => r.success).length,
    failed_count: results.filter(r => !r.success).length,
    results: results,
    timestamp: new Date().toISOString()
  };

  const summaryFile = path.join(RESULTS_DIR, 'test_results_summary.json');
  await fs.writeFile(summaryFile, JSON.stringify(summary, null, 2), 'utf-8');

  console.log('\n' + '='.repeat(80));
  console.log('测试执行完成');
  console.log('='.repeat(80));
  console.log(`总计: ${test_cases.length} 个测试用例`);
  console.log(`成功: ${summary.success_count} 个`);
  console.log(`失败: ${summary.failed_count} 个`);
  console.log(`\n结果已保存到: ${RESULTS_DIR}`);

  return summary;
}

// 主函数
if (require.main === module) {
  runAllTestCases()
    .then(summary => {
      console.log('\n✅ 测试运行完成');
      process.exit(summary.failed_count > 0 ? 1 : 0);
    })
    .catch(error => {
      console.error('\n❌ 测试运行失败:', error);
      process.exit(1);
    });
}

module.exports = { runAllTestCases, runTestCase };

