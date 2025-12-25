/**
 * 评估器
 * 按照 PDCA 方法评估测试结果
 */

const fs = require('fs').promises;
const path = require('path');

const RESULTS_DIR = path.join(__dirname, 'results');
const TEST_CASES_FILE = path.join(__dirname, 'calculator_test_cases.json');

// 检查 diff 格式是否符合规范
function checkDiffFormat(responseText) {
  const checks = {
    hasDiffHeader: false,
    hasFilePaths: false,
    hasHunkHeader: false,
    usesRelativePaths: false,
    usesForwardSlashes: false,
    formatValid: false
  };

  // 检查是否包含 diff --git 头部
  if (responseText.includes('diff --git')) {
    checks.hasDiffHeader = true;
  }

  // 检查是否包含文件路径声明
  if (responseText.includes('--- a/') && responseText.includes('+++ b/')) {
    checks.hasFilePaths = true;
  }

  // 检查是否包含 hunk 头部
  if (responseText.match(/@@\s*-\d+,\d+\s*\+\d+,\d+\s*@@/)) {
    checks.hasHunkHeader = true;
  }

  // 检查是否使用相对路径（不包含绝对路径）
  if (!responseText.match(/[A-Z]:\\/)) {
    checks.usesRelativePaths = true;
  }

  // 检查是否使用正斜杠
  if (!responseText.includes('\\')) {
    checks.usesForwardSlashes = true;
  }

  // 综合判断格式是否有效
  checks.formatValid = checks.hasDiffHeader && checks.hasFilePaths && checks.hasHunkHeader;

  return checks;
}

// 检查代码质量
function checkCodeQuality(responseText) {
  const checks = {
    hasDocstrings: false,
    hasTypeHints: false,
    hasErrorHandling: false,
    codeStructure: 'unknown'
  };

  // 检查是否有文档字符串
  if (responseText.includes('"""') || responseText.includes("'''")) {
    checks.hasDocstrings = true;
  }

  // 检查是否有类型提示
  if (responseText.includes('->') || responseText.includes(': float') || responseText.includes(': int')) {
    checks.hasTypeHints = true;
  }

  // 检查是否有异常处理
  if (responseText.includes('raise') || responseText.includes('except') || responseText.includes('ValueError')) {
    checks.hasErrorHandling = true;
  }

  // 检查代码结构
  if (responseText.includes('class') && responseText.includes('def')) {
    checks.codeStructure = 'class_based';
  } else if (responseText.includes('def')) {
    checks.codeStructure = 'function_based';
  }

  return checks;
}

// 检查功能完整性
function checkFunctionality(testCase, responseText) {
  const checks = {
    expectedFilesCreated: [],
    actualFilesCreated: [],
    expectedFeatures: [],
    actualFeatures: [],
    functionalityComplete: false
  };

  // 提取预期文件
  if (testCase.expected_output.files_created) {
    checks.expectedFilesCreated = testCase.expected_output.files_created;
  }

  // 从响应中提取实际创建的文件
  const fileMatches = responseText.match(/文件[：:]\s*([^\n]+)/g) || [];
  const diffFileMatches = responseText.match(/diff --git\s+a\/([^\s]+)\s+b\/([^\s]+)/g) || [];
  
  fileMatches.forEach(match => {
    const filePath = match.replace(/文件[：:]\s*/, '').trim();
    if (filePath) checks.actualFilesCreated.push(filePath);
  });

  diffFileMatches.forEach(match => {
    const newFileMatch = match.match(/b\/([^\s]+)/);
    if (newFileMatch) {
      checks.actualFilesCreated.push(newFileMatch[1]);
    }
  });

  // 检查预期功能
  if (testCase.expected_output.method_added) {
    checks.expectedFeatures.push(testCase.expected_output.method_added);
  }
  if (testCase.expected_output.features_added) {
    checks.expectedFeatures.push(...testCase.expected_output.features_added);
  }

  // 从响应中提取实际功能
  const methodMatches = responseText.match(/def\s+(\w+)\s*\(/g) || [];
  methodMatches.forEach(match => {
    const methodName = match.replace(/def\s+/, '').replace(/\s*\(/, '');
    checks.actualFeatures.push(methodName);
  });

  // 判断功能是否完整
  if (checks.expectedFeatures.length > 0) {
    const allFeaturesFound = checks.expectedFeatures.every(feature => 
      checks.actualFeatures.some(actual => actual.includes(feature))
    );
    checks.functionalityComplete = allFeaturesFound;
  } else {
    checks.functionalityComplete = true; // 如果没有明确要求，认为完整
  }

  return checks;
}

// 评估单个测试用例结果
function evaluateTestCase(testCase, result) {
  const evaluation = {
    testCaseId: result.testCaseId,
    testCaseName: result.testCaseName,
    category: result.category,
    success: result.success,
    evaluations: {}
  };

  if (!result.success) {
    evaluation.evaluations.error = {
      message: result.actualOutput.error,
      severity: 'critical'
    };
    return evaluation;
  }

  const responseText = result.actualOutput.response || '';

  // 1. 检查 diff 格式
  if (result.category === 'GENERATE' || result.category === 'MODIFY') {
    evaluation.evaluations.diffFormat = checkDiffFormat(responseText);
  }

  // 2. 检查代码质量
  evaluation.evaluations.codeQuality = checkCodeQuality(responseText);

  // 3. 检查功能完整性
  evaluation.evaluations.functionality = checkFunctionality(testCase, responseText);

  // 4. 综合评分
  let score = 0;
  let maxScore = 0;

  // Diff 格式评分（如果适用）
  if (evaluation.evaluations.diffFormat) {
    const df = evaluation.evaluations.diffFormat;
    maxScore += 5;
    if (df.hasDiffHeader) score += 1;
    if (df.hasFilePaths) score += 1;
    if (df.hasHunkHeader) score += 1;
    if (df.usesRelativePaths) score += 1;
    if (df.usesForwardSlashes) score += 1;
  }

  // 代码质量评分
  const cq = evaluation.evaluations.codeQuality;
  maxScore += 4;
  if (cq.hasDocstrings) score += 1;
  if (cq.hasTypeHints) score += 1;
  if (cq.hasErrorHandling) score += 1;
  if (cq.codeStructure !== 'unknown') score += 1;

  // 功能完整性评分
  const func = evaluation.evaluations.functionality;
  maxScore += 2;
  if (func.functionalityComplete) score += 2;

  evaluation.score = maxScore > 0 ? (score / maxScore * 100).toFixed(2) : 0;
  evaluation.maxScore = maxScore;
  evaluation.actualScore = score;

  return evaluation;
}

// 生成优化建议
function generateOptimizationSuggestions(evaluations) {
  const suggestions = {
    prompt_optimizations: [],
    tool_optimizations: [],
    general_suggestions: []
  };

  // 分析 diff 格式问题
  const diffFormatIssues = evaluations.filter(e => 
    e.evaluations.diffFormat && !e.evaluations.diffFormat.formatValid
  );

  if (diffFormatIssues.length > 0) {
    suggestions.prompt_optimizations.push({
      issue: 'diff格式不符合规范',
      count: diffFormatIssues.length,
      suggestion: '在提示词中更明确地强调diff格式要求，特别是diff头部、文件路径和hunk头部的格式',
      priority: 'high'
    });
  }

  // 分析代码质量问题
  const codeQualityIssues = evaluations.filter(e => {
    const cq = e.evaluations.codeQuality;
    return !cq.hasDocstrings || !cq.hasTypeHints || !cq.hasErrorHandling;
  });

  if (codeQualityIssues.length > 0) {
    suggestions.prompt_optimizations.push({
      issue: '代码质量有待提升',
      count: codeQualityIssues.length,
      suggestion: '在提示词中强调代码质量要求：文档字符串、类型提示、异常处理',
      priority: 'medium'
    });
  }

  // 分析功能完整性问题
  const functionalityIssues = evaluations.filter(e => 
    e.evaluations.functionality && !e.evaluations.functionality.functionalityComplete
  );

  if (functionalityIssues.length > 0) {
    suggestions.prompt_optimizations.push({
      issue: '功能实现不完整',
      count: functionalityIssues.length,
      suggestion: '在提示词中更明确地列出需要实现的功能点，并在工具调用后验证功能完整性',
      priority: 'high'
    });
  }

  // 工具使用建议
  const lowScores = evaluations.filter(e => parseFloat(e.score) < 60);
  if (lowScores.length > 0) {
    suggestions.tool_optimizations.push({
      issue: '部分测试用例得分较低',
      count: lowScores.length,
      suggestion: '考虑优化任务链构建器，确保在代码生成场景中正确使用工具',
      priority: 'medium'
    });
  }

  return suggestions;
}

// 主评估函数
async function evaluateResults() {
  console.log('='.repeat(80));
  console.log('开始评估测试结果 (PDCA - Check 阶段)');
  console.log('='.repeat(80));

  // 读取测试用例
  let testCasesData;
  try {
    const content = await fs.readFile(TEST_CASES_FILE, 'utf-8');
    testCasesData = JSON.parse(content);
  } catch (error) {
    console.error(`读取测试用例文件失败: ${error.message}`);
    process.exit(1);
  }

  // 读取测试结果
  const summaryFile = path.join(RESULTS_DIR, 'test_results_summary.json');
  let summary;
  try {
    const content = await fs.readFile(summaryFile, 'utf-8');
    summary = JSON.parse(content);
  } catch (error) {
    console.error(`读取测试结果文件失败: ${error.message}`);
    process.exit(1);
  }

  console.log(`\n评估 ${summary.results.length} 个测试用例结果...\n`);

  // 创建测试用例映射
  const testCaseMap = new Map();
  testCasesData.test_cases.forEach(tc => {
    testCaseMap.set(tc.id, tc);
  });

  // 评估每个结果
  const evaluations = [];
  for (const result of summary.results) {
    const testCase = testCaseMap.get(result.testCaseId);
    if (testCase) {
      const evaluation = evaluateTestCase(testCase, result);
      evaluations.push(evaluation);
    }
  }

  // 生成优化建议
  const suggestions = generateOptimizationSuggestions(evaluations);

  // 生成评估报告
  const report = {
    timestamp: new Date().toISOString(),
    summary: {
      total_cases: evaluations.length,
      average_score: (evaluations.reduce((sum, e) => sum + parseFloat(e.score || 0), 0) / evaluations.length).toFixed(2),
      score_distribution: {
        excellent: evaluations.filter(e => parseFloat(e.score) >= 90).length,
        good: evaluations.filter(e => parseFloat(e.score) >= 70 && parseFloat(e.score) < 90).length,
        fair: evaluations.filter(e => parseFloat(e.score) >= 60 && parseFloat(e.score) < 70).length,
        poor: evaluations.filter(e => parseFloat(e.score) < 60).length
      }
    },
    evaluations: evaluations,
    optimization_suggestions: suggestions
  };

  // 保存评估报告
  const reportFile = path.join(RESULTS_DIR, 'evaluation_report.json');
  await fs.writeFile(reportFile, JSON.stringify(report, null, 2), 'utf-8');

  // 打印评估结果
  console.log('='.repeat(80));
  console.log('评估结果摘要');
  console.log('='.repeat(80));
  console.log(`总测试用例数: ${report.summary.total_cases}`);
  console.log(`平均得分: ${report.summary.average_score}%`);
  console.log(`\n得分分布:`);
  console.log(`  优秀 (≥90%): ${report.summary.score_distribution.excellent}`);
  console.log(`  良好 (70-89%): ${report.summary.score_distribution.good}`);
  console.log(`  一般 (60-69%): ${report.summary.score_distribution.fair}`);
  console.log(`  较差 (<60%): ${report.summary.score_distribution.poor}`);

  console.log(`\n优化建议:`);
  console.log(`  提示词优化: ${suggestions.prompt_optimizations.length} 条`);
  console.log(`  工具优化: ${suggestions.tool_optimizations.length} 条`);
  console.log(`  通用建议: ${suggestions.general_suggestions.length} 条`);

  console.log(`\n详细报告已保存到: ${reportFile}`);

  return report;
}

// 主函数
if (require.main === module) {
  evaluateResults()
    .then(() => {
      console.log('\n✅ 评估完成');
      process.exit(0);
    })
    .catch(error => {
      console.error('\n❌ 评估失败:', error);
      process.exit(1);
    });
}

module.exports = { evaluateResults, evaluateTestCase, generateOptimizationSuggestions };

