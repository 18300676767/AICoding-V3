/**
 * 轻量级静态代码结构分析工具
 * 使用正则表达式和简单规则提取代码结构，无需AST解析
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';

/**
 * 代码结构信息
 */
interface CodeStructure {
  file: string;
  language?: string;
  classes: Array<{
    name: string;
    line: number;
    methods?: string[];
  }>;
  functions: Array<{
    name: string;
    line: number;
    signature?: string;
  }>;
  imports: Array<{
    module: string;
    line: number;
  }>;
  exports: Array<{
    name: string;
    line: number;
    type: 'function' | 'class' | 'variable' | 'default';
  }>;
  dependencies: string[]; // 依赖的文件路径
}

/**
 * 轻量级代码结构分析工具定义
 */
export const analyzeCodeStructureTool: ToolDefinition = {
  name: 'analyze_code_structure',
  description: '分析代码文件的结构（类、函数、导入、导出等）。使用轻量级静态分析，无需AST解析。适用于快速理解代码结构、识别设计模式、分析依赖关系。',
  category: ToolCategory.CODE_ANALYSIS,
  architecture: ToolArchitecture.STATIC_ANALYSIS,
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: '要分析的文件路径（相对路径）'
      },
      includeDependencies: {
        type: 'boolean',
        description: '是否分析依赖关系（可选，默认 false）',
        default: false
      }
    },
    required: ['filePath']
  },
  permissions: [
    {
      type: 'read',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { filePath, includeDependencies = false } = params;

    try {
      // 验证路径
      const pathValidation = validateWorkspacePath(filePath, context.workspaceRoot);
      if (!pathValidation.valid) {
        return {
          success: false,
          error: pathValidation.reason
        };
      }

      // 读取文件
      const absolutePath = path.resolve(context.workspaceRoot, filePath);
      const content = await fs.readFile(absolutePath, 'utf-8');
      const lines = content.split('\n');

      // 检测语言
      const ext = path.extname(filePath).toLowerCase();
      const languageMap: Record<string, string> = {
        '.ts': 'TypeScript',
        '.tsx': 'TypeScript',
        '.js': 'JavaScript',
        '.jsx': 'JavaScript',
        '.py': 'Python',
        '.java': 'Java',
        '.go': 'Go',
        '.rs': 'Rust',
        '.cpp': 'C++',
        '.c': 'C',
        '.cs': 'C#'
      };
      const language = languageMap[ext] || 'Unknown';

      const structure: CodeStructure = {
        file: filePath,
        language,
        classes: [],
        functions: [],
        imports: [],
        exports: [],
        dependencies: []
      };

      // 分析不同语言的代码结构
      if (language === 'TypeScript' || language === 'JavaScript') {
        analyzeJavaScriptLike(content, lines, structure);
      } else if (language === 'Python') {
        analyzePython(content, lines, structure);
      } else {
        // 通用分析（基于常见模式）
        analyzeGeneric(content, lines, structure);
      }

      // 分析依赖关系
      if (includeDependencies) {
        structure.dependencies = extractDependencies(content, language, context.workspaceRoot);
      }

      const duration = Date.now() - startTime;

      return {
        success: true,
        data: structure,
        metadata: {
          duration,
          language,
          totalLines: lines.length
        }
      };
    } catch (error: any) {
      return {
        success: false,
        error: `Failed to analyze code structure: ${error.message}`
      };
    }
  }
};

/**
 * 分析 JavaScript/TypeScript 代码
 */
function analyzeJavaScriptLike(content: string, lines: string[], structure: CodeStructure): void {
  // 类定义：class ClassName
  const classRegex = /^(export\s+)?(abstract\s+)?(default\s+)?class\s+(\w+)/;
  // 函数定义：function functionName 或 const functionName = 
  const functionRegex = /^(export\s+)?(async\s+)?function\s+(\w+)|^(export\s+)?(const|let|var)\s+(\w+)\s*=\s*(\(|async\s*\()/;
  // 导入：import ... from '...'
  const importRegex = /^import\s+(.+?)\s+from\s+['"](.+?)['"]/;
  // 导出：export ...
  const exportRegex = /^export\s+(default\s+)?(function|class|const|let|var|interface|type)\s+(\w+)/;

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    // 类
    const classMatch = trimmed.match(classRegex);
    if (classMatch) {
      structure.classes.push({
        name: classMatch[4] || classMatch[3],
        line: index + 1
      });
    }

    // 函数
    const functionMatch = trimmed.match(functionRegex);
    if (functionMatch) {
      const funcName = functionMatch[3] || functionMatch[6];
      if (funcName) {
        structure.functions.push({
          name: funcName,
          line: index + 1,
          signature: trimmed.substring(0, 100) // 截取签名部分
        });
      }
    }

    // 导入
    const importMatch = trimmed.match(importRegex);
    if (importMatch) {
      structure.imports.push({
        module: importMatch[2],
        line: index + 1
      });
    }

    // 导出
    const exportMatch = trimmed.match(exportRegex);
    if (exportMatch) {
      structure.exports.push({
        name: exportMatch[3],
        line: index + 1,
        type: exportMatch[2] === 'function' ? 'function' : 
              exportMatch[2] === 'class' ? 'class' : 
              exportMatch[2] === 'interface' || exportMatch[2] === 'type' ? 'variable' : 'variable'
      });
    }
  });
}

/**
 * 分析 Python 代码
 */
function analyzePython(content: string, lines: string[], structure: CodeStructure): void {
  // 类定义：class ClassName
  const classRegex = /^class\s+(\w+)/;
  // 函数定义：def function_name
  const functionRegex = /^def\s+(\w+)/;
  // 导入：import ... 或 from ... import ...
  const importRegex = /^(import\s+(\w+)|from\s+([\w.]+)\s+import)/;

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    // 类
    const classMatch = trimmed.match(classRegex);
    if (classMatch) {
      structure.classes.push({
        name: classMatch[1],
        line: index + 1
      });
    }

    // 函数
    const functionMatch = trimmed.match(functionRegex);
    if (functionMatch) {
      structure.functions.push({
        name: functionMatch[1],
        line: index + 1,
        signature: trimmed.substring(0, 100)
      });
    }

    // 导入
    const importMatch = trimmed.match(importRegex);
    if (importMatch) {
      structure.imports.push({
        module: importMatch[2] || importMatch[3] || 'unknown',
        line: index + 1
      });
    }
  });
}

/**
 * 通用分析（适用于其他语言）
 */
function analyzeGeneric(content: string, lines: string[], structure: CodeStructure): void {
  // 尝试识别常见的代码模式
  const functionPatterns = [
    /^(public\s+|private\s+|protected\s+)?(static\s+)?\w+\s+\w+\s*\(/, // Java/C# 风格
    /^fn\s+(\w+)/, // Rust
    /^func\s+(\w+)/ // Go
  ];

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    
    for (const pattern of functionPatterns) {
      const match = trimmed.match(pattern);
      if (match) {
        structure.functions.push({
          name: match[1] || 'unknown',
          line: index + 1,
          signature: trimmed.substring(0, 100)
        });
        break;
      }
    }
  });
}

/**
 * 提取依赖关系
 */
function extractDependencies(content: string, language: string, workspaceRoot: string): string[] {
  const dependencies: string[] = [];
  
  if (language === 'TypeScript' || language === 'JavaScript') {
    // import ... from './path' 或 import ... from '../path'
    const importRegex = /from\s+['"](\.\.?\/[^'"]+)['"]/g;
    let match;
    while ((match = importRegex.exec(content)) !== null) {
      dependencies.push(match[1]);
    }
  } else if (language === 'Python') {
    // from .module import 或 from ..module import
    const fromRegex = /from\s+(\.\.?\/?[\w.]+)\s+import/g;
    let match;
    while ((match = fromRegex.exec(content)) !== null) {
      dependencies.push(match[1]);
    }
  }

  return dependencies;
}

