/**
 * 读取代码依赖图工具
 * 读取项目的代码依赖关系图，理解代码之间的调用和依赖关系
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';
import { loadProjectSnapshot } from '../../../project/snapshot';
import { logger } from '../../../observability/logger';

/**
 * 依赖关系信息
 */
interface DependencyInfo {
  file: string;
  imports: Array<{
    module: string;
    type: 'local' | 'external' | 'builtin';
    path?: string; // 如果是本地模块，提供相对路径
  }>;
  exports: string[]; // 导出的符号
  dependents?: string[]; // 依赖此文件的其他文件
}

/**
 * 读取代码依赖图工具定义
 */
export const readDependencyGraphTool: ToolDefinition = {
  name: 'read_dependency_graph',
  description: '读取项目的代码依赖关系图。用于理解文件之间的导入/导出关系、调用关系，帮助理解代码架构和影响范围。适用于需要理解代码依赖、分析影响范围、规划重构的场景。',
  category: ToolCategory.CODE_ANALYSIS,
  architecture: ToolArchitecture.STATIC_ANALYSIS,
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: '要分析的文件路径（相对路径）。如果为空，则分析整个项目'
      },
      includeExternal: {
        type: 'boolean',
        description: '是否包含外部依赖（可选，默认 false）',
        default: false
      },
      maxDepth: {
        type: 'number',
        description: '最大依赖深度（可选，默认 3）',
        default: 3
      }
    },
    required: []
  },
  permissions: [
    {
      type: 'read',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { filePath, includeExternal = false, maxDepth = 3 } = params;

    try {
      // 尝试从项目快照加载依赖信息
      let dependencyGraph: any = null;
      try {
        const snapshot = await loadProjectSnapshot(context.workspaceRoot);
        if (snapshot && snapshot.dependencies) {
          dependencyGraph = snapshot.dependencies;
        }
      } catch (error) {
        logger.warn('local-service.tools', 'readDependencyGraph.snapshotFailed', '无法加载项目快照', {
          error: (error as Error).message
        });
      }

      // 如果指定了文件，分析该文件的依赖
      if (filePath) {
        const pathValidation = validateWorkspacePath(filePath, context.workspaceRoot);
        if (!pathValidation.valid) {
          return {
            success: false,
            error: pathValidation.reason
          };
        }

        const absolutePath = path.resolve(context.workspaceRoot, filePath);
        const content = await fs.readFile(absolutePath, 'utf-8');
        
        const fileDeps = analyzeFileDependencies(content, filePath, context.workspaceRoot);

        const duration = Date.now() - startTime;

        return {
          success: true,
          data: {
            file: filePath,
            dependencies: fileDeps.imports,
            exports: fileDeps.exports,
            projectDependencies: dependencyGraph || null
          },
          metadata: {
            duration
          }
        };
      }

      // 如果没有指定文件，返回项目级别的依赖图
      const duration = Date.now() - startTime;

      return {
        success: true,
        data: {
          projectDependencies: dependencyGraph || {},
          note: '项目级别的依赖图，从项目快照中提取'
        },
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      return {
        success: false,
        error: `Failed to read dependency graph: ${error.message}`
      };
    }
  }
};

/**
 * 分析文件的依赖关系
 */
function analyzeFileDependencies(
  content: string,
  filePath: string,
  workspaceRoot: string
): DependencyInfo {
  const imports: DependencyInfo['imports'] = [];
  const exports: string[] = [];
  const lines = content.split('\n');

  // 检测语言
  const ext = path.extname(filePath).toLowerCase();
  const isPython = ext === '.py';
  const isJS = ['.js', '.jsx', '.ts', '.tsx'].includes(ext);

  lines.forEach((line) => {
    const trimmed = line.trim();

    if (isPython) {
      // Python: import xxx 或 from xxx import yyy
      const importMatch = trimmed.match(/^import\s+(\w+)/);
      if (importMatch) {
        imports.push({
          module: importMatch[1],
          type: 'builtin' as const
        });
      }

      const fromMatch = trimmed.match(/^from\s+([\w.]+)\s+import/);
      if (fromMatch) {
        const module = fromMatch[1];
        const isLocal = module.startsWith('.') || !module.includes('.');
        imports.push({
          module,
          type: (isLocal ? 'local' : 'external') as 'local' | 'external',
          path: isLocal ? resolvePythonPath(module, filePath, workspaceRoot) : undefined
        });
      }

      // Python: def function_name 或 class ClassName
      const defMatch = trimmed.match(/^(def|class)\s+(\w+)/);
      if (defMatch) {
        exports.push(defMatch[2]);
      }
    } else if (isJS) {
      // JavaScript/TypeScript: import ... from '...'
      const importMatch = trimmed.match(/^import\s+.+?\s+from\s+['"](.+?)['"]/);
      if (importMatch) {
        const module = importMatch[1];
        const isLocal = module.startsWith('.') || module.startsWith('/');
        imports.push({
          module,
          type: (isLocal ? 'local' : 'external') as 'local' | 'external',
          path: isLocal ? resolveJSPath(module, filePath, workspaceRoot) : undefined
        });
      }

      // JavaScript/TypeScript: export ...
      const exportMatch = trimmed.match(/^export\s+(?:default\s+)?(?:function|class|const|let|var)\s+(\w+)/);
      if (exportMatch) {
        exports.push(exportMatch[1]);
      }
    }
  });

  return {
    file: filePath,
    imports,
    exports
  };
}

/**
 * 解析 Python 模块路径
 */
function resolvePythonPath(module: string, currentFile: string, workspaceRoot: string): string | undefined {
  if (module.startsWith('.')) {
    const currentDir = path.dirname(currentFile);
    const relativePath = path.resolve(currentDir, module.replace(/\./g, '/'));
    return path.relative(workspaceRoot, relativePath);
  }
  return undefined;
}

/**
 * 解析 JavaScript 模块路径
 */
function resolveJSPath(module: string, currentFile: string, workspaceRoot: string): string | undefined {
  if (module.startsWith('.')) {
    const currentDir = path.dirname(currentFile);
    const modulePath = module.endsWith('.js') || module.endsWith('.ts') 
      ? module 
      : `${module}.js`; // 简化处理
    const absolutePath = path.resolve(currentDir, modulePath);
    return path.relative(workspaceRoot, absolutePath);
  }
  return undefined;
}

