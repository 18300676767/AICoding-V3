/**
 * 增强评估器
 * 不仅检查文本格式，还实际验证输出质量
 * - 检查是否真的创建了文件
 * - 检查代码是否真的可以执行
 * - 检查diff格式是否真的可以被解析和应用
 */

const fs = require('fs').promises;
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');

const execAsync = promisify(exec);

const RESULTS_DIR = path.join(__dirname, 'results');
const TEST_CASES_FILE = path.join(__dirname, 'calculator_test_cases.json');
const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..', 'tests');

// 解析diff格式，提取实际文件路径和内容
function parseDiffFromResponse(responseText) {
  const diffs = [];
  
  // 匹配 ```diff 代码块
  const diffBlockRegex = /```diff\s*\n([\s\S]*?)```/g;
  let match;
  
  while ((match = diffBlockRegex.exec(responseText)) !== null) {
    const diffContent = match[1].trim();
    
    // 提取文件路径
    const filePathMatch = diffContent.match(/diff --git\s+a\/(.+?)\s+b\/(.+?)$/m) ||
                         diffContent.match(/\+\+\+\s+b\/(.+?)$/m);
    
    if (filePathMatch) {
      const filePath = filePathMatch[filePathMatch.length - 1].trim();
      
      // 提取新文件内容
      const lines = diffContent.split('\n');
      const newContent = [];
      let inHunk = false;
      
      for (const line of lines) {
        if (line.startsWith('@@') && line.includes('@@')) {
          inHunk = true;
          continue;
        }
        
        if (inHunk) {
          if (line.startsWith('+') && !line.startsWith('+++')) {
            newContent.push(line.substring(1));
          } else if (line.startsWith(' ') && inHunk) {
            newContent.push(line.substring(1));
          }
        }
      }
      
      diffs.push({
        filePath,
        diffContent,
        newContent: newContent.join('\n'),
        isValid: filePath && diffContent.includes('diff --git')
      });
    }
  }
  
  return diffs;
}

// 检查文件是否真的被创建
async function checkFilesActuallyCreated(expectedFiles, workspaceRoot) {
  const results = {
    expectedFiles,
    actualFiles: [],
    missingFiles: [],
    extraFiles: [],
    allExist: false
  };
  
  for (const file of expectedFiles) {
    const fullPath = path.join(workspaceRoot, file);
    try {
      await fs.access(fullPath);
      results.actualFiles.push(file);
    } catch {
      results.missingFiles.push(file);
    }
  }
  
  results.allExist = results.missingFiles.length === 0;
  return results;
}

// 检查代码是否可以执行（语法检查）
async function checkCodeExecutable(filePath, workspaceRoot) {
  const fullPath = path.join(workspaceRoot, filePath);
  
  try {
    // 检查文件是否存在
    await fs.access(fullPath);
    
    // 读取文件内容
    const content = await fs.readFile(fullPath, 'utf-8');
    
    // 对于Python文件，尝试编译检查语法
    if (filePath.endsWith('.py')) {
      try {
        const { stdout, stderr } = await execAsync(`python -m py_compile "${fullPath}"`, {
          timeout: 5000,
          cwd: workspaceRoot
        });
        return {
          executable: true,
          syntaxValid: true,
          error: null
        };
      } catch (error) {
        return {
          executable: false,
          syntaxValid: false,
          error: error.message
        };
      }
    }
    
    // 对于其他文件类型，至少检查文件不为空
    return {
      executable: content.length > 0,
      syntaxValid: null, // 无法验证
      error: content.length === 0 ? '文件为空' : null
    };
  } catch (error) {
    return {
      executable: false,
      syntaxValid: false,
      error: error.message
    };
  }
}

// 检查diff格式是否真的可以被解析和应用
function checkDiffParseable(diffContent) {
  const checks = {
    canExtractFilePath: false,
    canExtractContent: false,
    canApply: false,
    parseable: false
  };
  
  try {
    // 尝试提取文件路径
    const filePathMatch = diffContent.match(/diff --git\s+a\/(.+?)\s+b\/(.+?)$/m) ||
                         diffContent.match(/\+\+\+\s+b\/(.+?)$/m);
    if (filePathMatch) {
      checks.canExtractFilePath = true;
    }
    
    // 尝试提取内容
    const lines = diffContent.split('\n');
    let hasContent = false;
    let inHunk = false;
    
    for (const line of lines) {
      if (line.startsWith('@@') && line.includes('@@')) {
        inHunk = true;
        continue;
      }
      
      if (inHunk && (line.startsWith('+') || line.startsWith(' '))) {
        hasContent = true;
        break;
      }
    }
    
    checks.canExtractContent = hasContent;
    
    // 检查是否可以应用（需要完整的diff格式）
    const hasHeader = diffContent.includes('diff --git');
    const hasPaths = diffContent.includes('--- a/') && diffContent.includes('+++ b/');
    const hasHunk = diffContent.match(/@@\s*-\d+,\d+\s*\+\d+,\d+\s*@@/);
    
    checks.canApply = hasHeader && hasPaths && !!hasHunk;
    checks.parseable = checks.canExtractFilePath && checks.canExtractContent;
  } catch (error) {
    checks.error = error.message;
  }
  
  return checks;
}

// 增强的diff格式检查
function checkDiffFormatEnhanced(responseText) {
  const checks = {
    hasDiffHeader: false,
    hasFilePaths: false,
    hasHunkHeader: false,
    usesRelativePaths: false,
    usesForwardSlashes: false,
    formatValid: false,
    // 新增：实际解析检查
    parseable: false,
    extractableFiles: [],
    hasPlainCodeBlocks: false // 检查是否有普通代码块（不应该有）
  };
  
  // 检查是否有普通代码块（这是问题）
  const plainCodeBlockRegex = /```(python|javascript|typescript|js|ts|java|go|rust|cpp|c|html|css|json|yaml|yml|xml|sql|sh|bash|shell)\s*\n/gi;
  if (plainCodeBlockRegex.test(responseText)) {
    checks.hasPlainCodeBlocks = true;
  }
  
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
  
  // 尝试解析diff
  const diffs = parseDiffFromResponse(responseText);
  if (diffs.length > 0) {
    checks.extractableFiles = diffs.map(d => d.filePath);
    checks.parseable = diffs.some(d => d.isValid);
    
    // 检查每个diff是否可解析
    for (const diff of diffs) {
      const parseCheck = checkDiffParseable(diff.diffContent);
      if (parseCheck.parseable) {
        checks.parseable = true;
      }
    }
  }
  
  // 综合判断格式是否有效
  checks.formatValid = checks.hasDiffHeader && checks.hasFilePaths && checks.hasHunkHeader && checks.parseable;
  
  return checks;
}

// 增强的评估函数
async function evaluateTestCaseEnhanced(testCase, result) {
  const evaluation = {
    testCaseId: result.testCaseId,
    testCaseName: result.testCaseName,
    category: result.category,
    success: result.success,
    evaluations: {},
    realWorldChecks: {} // 新增：实际验证
  };
  
  if (!result.success) {
    evaluation.evaluations.error = {
      message: result.actualOutput.error,
      severity: 'critical'
    };
    return evaluation;
  }
  
  const responseText = result.actualOutput.response || '';
  
  // 1. 增强的diff格式检查
  if (result.category === 'GENERATE' || result.category === 'MODIFY') {
    evaluation.evaluations.diffFormat = checkDiffFormatEnhanced(responseText);
    
    // 实际验证：检查文件是否真的被创建
    if (testCase.expected_output.files_created) {
      const fileCheck = await checkFilesActuallyCreated(
        testCase.expected_output.files_created,
        WORKSPACE_ROOT
      );
      evaluation.realWorldChecks.filesCreated = fileCheck;
      
      // 检查每个文件是否可以执行
      const fileExecutability = {};
      for (const file of fileCheck.actualFiles) {
        fileExecutability[file] = await checkCodeExecutable(file, WORKSPACE_ROOT);
      }
      evaluation.realWorldChecks.fileExecutability = fileExecutability;
    }
    
    // 实际验证：检查diff是否真的可以被解析
    const diffs = parseDiffFromResponse(responseText);
    if (diffs.length > 0) {
      const diffParseability = diffs.map(diff => ({
        filePath: diff.filePath,
        parseable: checkDiffParseable(diff.diffContent)
      }));
      evaluation.realWorldChecks.diffParseability = diffParseability;
    }
  }
  
  // 2. 代码质量检查（保持原有逻辑）
  evaluation.evaluations.codeQuality = checkCodeQuality(responseText);
  
  // 3. 功能完整性检查（保持原有逻辑）
  evaluation.evaluations.functionality = checkFunctionality(testCase, responseText);
  
  // 4. 综合评分（考虑实际验证结果）
  let score = 0;
  let maxScore = 0;
  
  // Diff 格式评分（如果适用）
  if (evaluation.evaluations.diffFormat) {
    const df = evaluation.evaluations.diffFormat;
    maxScore += 6; // 增加权重
    if (df.hasDiffHeader) score += 1;
    if (df.hasFilePaths) score += 1;
    if (df.hasHunkHeader) score += 1;
    if (df.usesRelativePaths) score += 1;
    if (df.usesForwardSlashes) score += 1;
    if (df.parseable) score += 1; // 新增：可解析性
    if (!df.hasPlainCodeBlocks) score += 0; // 如果有普通代码块，不扣分但也不加分
    else if (df.hasPlainCodeBlocks && !df.formatValid) score -= 2; // 有普通代码块且无diff格式，扣分
  }
  
  // 实际文件创建验证
  if (evaluation.realWorldChecks.filesCreated) {
    const fc = evaluation.realWorldChecks.filesCreated;
    maxScore += 3;
    if (fc.allExist) score += 3;
    else score += (fc.actualFiles.length / fc.expectedFiles.length) * 3;
  }
  
  // 代码可执行性验证
  if (evaluation.realWorldChecks.fileExecutability) {
    const fe = evaluation.realWorldChecks.fileExecutability;
    maxScore += 2;
    const executableCount = Object.values(fe).filter(f => f.executable).length;
    const totalCount = Object.keys(fe).length;
    if (totalCount > 0) {
      score += (executableCount / totalCount) * 2;
    }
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

// 检查代码质量（从原评估器复制）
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

// 检查功能完整性（从原评估器复制）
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

// 主评估函数
async function evaluateResultsEnhanced() {
  console.log('='.repeat(80));
  console.log('开始增强评估测试结果 (PDCA - Check 阶段)');
  console.log('='.repeat(80));
  console.log('⚠️  增强模式：实际验证文件创建、代码可执行性、diff可解析性');
  console.log('');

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

  console.log(`评估 ${summary.results.length} 个测试用例结果...\n`);

  // 创建测试用例映射
  const testCaseMap = new Map();
  testCasesData.test_cases.forEach(tc => {
    testCaseMap.set(tc.id, tc);
  });

  // 评估每个结果（增强版）
  const evaluations = [];
  for (const result of summary.results) {
    const testCase = testCaseMap.get(result.testCaseId);
    if (testCase) {
      console.log(`评估 ${result.testCaseId}...`);
      const evaluation = await evaluateTestCaseEnhanced(testCase, result);
      evaluations.push(evaluation);
    }
  }

  // 生成优化建议
  const suggestions = generateOptimizationSuggestions(evaluations);

  // 生成评估报告
  const report = {
    timestamp: new Date().toISOString(),
    evaluationMode: 'enhanced', // 标记为增强模式
    summary: {
      total_cases: evaluations.length,
      average_score: (evaluations.reduce((sum, e) => sum + parseFloat(e.score || 0), 0) / evaluations.length).toFixed(2),
      score_distribution: {
        excellent: evaluations.filter(e => parseFloat(e.score) >= 90).length,
        good: evaluations.filter(e => parseFloat(e.score) >= 70 && parseFloat(e.score) < 90).length,
        fair: evaluations.filter(e => parseFloat(e.score) >= 60 && parseFloat(e.score) < 70).length,
        poor: evaluations.filter(e => parseFloat(e.score) < 60).length
      },
      realWorldChecks: {
        filesActuallyCreated: evaluations.filter(e => 
          e.realWorldChecks?.filesCreated?.allExist
        ).length,
        codeExecutable: evaluations.filter(e => 
          Object.values(e.realWorldChecks?.fileExecutability || {}).some(f => f.executable)
        ).length,
        diffParseable: evaluations.filter(e => 
          e.evaluations.diffFormat?.parseable
        ).length
      }
    },
    evaluations: evaluations,
    optimization_suggestions: suggestions
  };

  // 保存评估报告
  const reportFile = path.join(RESULTS_DIR, 'evaluation_report_enhanced.json');
  await fs.writeFile(reportFile, JSON.stringify(report, null, 2), 'utf-8');

  // 打印评估结果
  console.log('\n' + '='.repeat(80));
  console.log('增强评估结果摘要');
  console.log('='.repeat(80));
  console.log(`总测试用例数: ${report.summary.total_cases}`);
  console.log(`平均得分: ${report.summary.average_score}%`);
  console.log(`\n得分分布:`);
  console.log(`  优秀 (≥90%): ${report.summary.score_distribution.excellent}`);
  console.log(`  良好 (70-89%): ${report.summary.score_distribution.good}`);
  console.log(`  一般 (60-69%): ${report.summary.score_distribution.fair}`);
  console.log(`  较差 (<60%): ${report.summary.score_distribution.poor}`);
  
  console.log(`\n实际验证结果:`);
  console.log(`  文件实际创建: ${report.summary.realWorldChecks.filesActuallyCreated}/${report.summary.total_cases}`);
  console.log(`  代码可执行: ${report.summary.realWorldChecks.codeExecutable}/${report.summary.total_cases}`);
  console.log(`  Diff可解析: ${report.summary.realWorldChecks.diffParseable}/${report.summary.total_cases}`);

  console.log(`\n优化建议:`);
  console.log(`  提示词优化: ${suggestions.prompt_optimizations.length} 条`);
  console.log(`  工具优化: ${suggestions.tool_optimizations.length} 条`);
  console.log(`  通用建议: ${suggestions.general_suggestions.length} 条`);

  console.log(`\n详细报告已保存到: ${reportFile}`);

  return report;
}

// 生成优化建议（从原评估器导入逻辑）
function generateOptimizationSuggestions(evaluations) {
  const suggestions = {
    prompt_optimizations: [],
    tool_optimizations: [],
    general_suggestions: []
  };

  // 分析diff格式问题
  const diffFormatIssues = evaluations.filter(e => 
    e.evaluations.diffFormat && !e.evaluations.diffFormat.formatValid
  );

  if (diffFormatIssues.length > 0) {
    const hasPlainCodeBlocks = diffFormatIssues.filter(e => 
      e.evaluations.diffFormat.hasPlainCodeBlocks
    ).length;
    
    suggestions.prompt_optimizations.push({
      issue: 'diff格式不符合规范',
      count: diffFormatIssues.length,
      hasPlainCodeBlocks: hasPlainCodeBlocks,
      suggestion: hasPlainCodeBlocks > 0 
        ? 'LLM返回了普通代码块而不是diff格式。必须在提示词中更强烈地禁止普通代码块，强制要求diff格式'
        : '在提示词中更明确地强调diff格式要求，特别是diff头部、文件路径和hunk头部的格式',
      priority: 'high'
    });
  }

  // 分析文件未创建问题
  const filesNotCreated = evaluations.filter(e => 
    e.realWorldChecks?.filesCreated && !e.realWorldChecks.filesCreated.allExist
  );

  if (filesNotCreated.length > 0) {
    suggestions.tool_optimizations.push({
      issue: '文件未实际创建',
      count: filesNotCreated.length,
      suggestion: 'LLM返回了代码但没有实际创建文件。需要确保使用apply_code_changes工具实际应用变更',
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

  return suggestions;
}

// 主函数
if (require.main === module) {
  evaluateResultsEnhanced()
    .then(() => {
      console.log('\n✅ 增强评估完成');
      process.exit(0);
    })
    .catch(error => {
      console.error('\n❌ 评估失败:', error);
      process.exit(1);
    });
}

module.exports = { evaluateResultsEnhanced, evaluateTestCaseEnhanced };

