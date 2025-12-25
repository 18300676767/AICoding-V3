/**
 * 分析项目结构工具
 * 识别项目目录结构、文件组织方式、模块划分等
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { logger } from '../../../observability/logger';

/**
 * 目录结构信息
 */
interface DirectoryStructure {
  name: string;
  type: 'directory' | 'file';
  children?: DirectoryStructure[];
  fileCount?: number;
  size?: number;
}

/**
 * 项目结构分析结果
 */
interface ProjectStructureAnalysis {
  root: DirectoryStructure;
  stats: {
    totalFiles: number;
    totalDirectories: number;
    totalSize: number;
    languages: Array<{ name: string; count: number }>;
  };
  organization: {
    type: string; // 'flat' | 'modular' | 'layered' | 'monorepo'
    mainDirectories: string[];
    entryPoints: string[];
  };
}

/**
 * 语言扩展名映射
 */
const LANGUAGE_EXTENSIONS: Record<string, string> = {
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
  '.cs': 'C#',
  '.rb': 'Ruby',
  '.php': 'PHP'
};

/**
 * 递归扫描目录结构
 */
async function scanDirectory(
  dirPath: string,
  relativePath: string,
  maxDepth: number,
  currentDepth: number,
  ignoredDirs: Set<string>
): Promise<DirectoryStructure | null> {
  if (currentDepth > maxDepth) {
    return null;
  }

  const dirName = path.basename(relativePath) || path.basename(dirPath);
  
  // 跳过忽略的目录
  if (ignoredDirs.has(dirName)) {
    return null;
  }

  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const children: DirectoryStructure[] = [];
    let fileCount = 0;
    let totalSize = 0;

    for (const entry of entries) {
      // 跳过隐藏文件和忽略目录
      if (entry.name.startsWith('.') && entry.name !== '.') {
        continue;
      }
      if (ignoredDirs.has(entry.name)) {
        continue;
      }

      const entryPath = path.join(dirPath, entry.name);
      const entryRelativePath = path.join(relativePath, entry.name).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        const child = await scanDirectory(
          entryPath,
          entryRelativePath,
          maxDepth,
          currentDepth + 1,
          ignoredDirs
        );
        if (child) {
          children.push(child);
          fileCount += child.fileCount || 0;
          totalSize += child.size || 0;
        }
      } else if (entry.isFile()) {
        try {
          const stats = await fs.stat(entryPath);
          children.push({
            name: entry.name,
            type: 'file',
            size: stats.size
          });
          fileCount++;
          totalSize += stats.size;
        } catch {
          // 忽略无法访问的文件
        }
      }
    }

    return {
      name: dirName,
      type: 'directory',
      children: children.length > 0 ? children : undefined,
      fileCount,
      size: totalSize
    };
  } catch {
    return null;
  }
}

/**
 * 检测项目组织方式
 */
function detectOrganization(structure: DirectoryStructure, entryPoints: string[]): string {
  const mainDirs = structure.children?.filter(c => c.type === 'directory') || [];
  
  // 检查是否有src目录
  const hasSrc = mainDirs.some(d => d.name === 'src' || d.name === 'lib');
  // 检查是否有多个顶级目录
  const hasMultipleTopLevel = mainDirs.length > 3;
  // 检查是否有packages或apps目录（monorepo）
  const hasPackages = mainDirs.some(d => d.name === 'packages' || d.name === 'apps');

  if (hasPackages) {
    return 'monorepo';
  } else if (hasSrc && mainDirs.length > 2) {
    return 'modular';
  } else if (hasSrc) {
    return 'layered';
  } else {
    return 'flat';
  }
}

/**
 * 检测入口点
 */
function detectEntryPoints(structure: DirectoryStructure): string[] {
  const entryPoints: string[] = [];
  const entryPatterns = [
    'main.py', 'app.py', 'index.py',
    'main.js', 'app.js', 'index.js',
    'main.ts', 'app.ts', 'index.ts',
    'main.go', 'main.rs', 'main.java'
  ];

  function search(node: DirectoryStructure, currentPath: string): void {
    if (node.type === 'file') {
      if (entryPatterns.includes(node.name)) {
        entryPoints.push(path.join(currentPath, node.name).replace(/\\/g, '/'));
      }
    } else if (node.children) {
      for (const child of node.children) {
        search(child, path.join(currentPath, child.name));
      }
    }
  }

  search(structure, '');
  return entryPoints;
}

/**
 * 统计语言分布
 */
function countLanguages(structure: DirectoryStructure): Array<{ name: string; count: number }> {
  const languageCounts: Record<string, number> = {};

  function count(node: DirectoryStructure): void {
    if (node.type === 'file') {
      const ext = path.extname(node.name).toLowerCase();
      const language = LANGUAGE_EXTENSIONS[ext];
      if (language) {
        languageCounts[language] = (languageCounts[language] || 0) + 1;
      }
    } else if (node.children) {
      for (const child of node.children) {
        count(child);
      }
    }
  }

  count(structure);
  return Object.entries(languageCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * 分析项目结构工具定义
 */
export const analyzeProjectStructureTool: ToolDefinition = {
  name: 'analyze_project_structure',
  description: '分析项目结构。识别项目目录结构、文件组织方式、模块划分等，用于生成文档和README。',
  category: ToolCategory.CODE_ANALYSIS,
  architecture: ToolArchitecture.STATIC_ANALYSIS,
  parameters: {
    type: 'object',
    properties: {
      includeFiles: {
        type: 'boolean',
        description: '是否包含文件列表（可选，默认true）',
        default: true
      },
      includeStats: {
        type: 'boolean',
        description: '是否包含统计信息（文件数、代码行数等）',
        default: true
      },
      maxDepth: {
        type: 'number',
        description: '最大目录深度（可选，默认5）',
        default: 5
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
    const { includeFiles = true, includeStats = true, maxDepth = 5 } = params;

    try {
      const ignoredDirs = new Set([
        'node_modules', '.git', 'dist', 'build', 'out',
        '.vscode', '.idea', '.vs', '__pycache__', '.pytest_cache',
        '.next', '.nuxt', 'coverage', '.nyc_output'
      ]);

      // 扫描目录结构
      const rootStructure = await scanDirectory(
        context.workspaceRoot,
        '',
        maxDepth,
        0,
        ignoredDirs
      );

      if (!rootStructure) {
        return {
          success: false,
          error: '无法扫描项目结构'
        };
      }

      // 检测入口点
      const entryPoints = detectEntryPoints(rootStructure);

      // 检测组织方式
      const organizationType = detectOrganization(rootStructure, entryPoints);
      const mainDirectories = rootStructure.children
        ?.filter(c => c.type === 'directory')
        .map(c => c.name) || [];

      // 统计语言分布
      const languages = countLanguages(rootStructure);

      // 计算统计信息
      const stats = {
        totalFiles: rootStructure.fileCount || 0,
        totalDirectories: countDirectories(rootStructure),
        totalSize: rootStructure.size || 0,
        languages
      };

      const duration = Date.now() - startTime;

      logger.info('local-service.tools', 'analyzeProjectStructure.completed', '项目结构分析完成', {
        totalFiles: stats.totalFiles,
        totalDirectories: stats.totalDirectories,
        organizationType,
        duration,
        traceId: context.traceId
      });

      return {
        success: true,
        data: {
          root: includeFiles ? rootStructure : { ...rootStructure, children: undefined },
          stats: includeStats ? stats : undefined,
          organization: {
            type: organizationType,
            mainDirectories,
            entryPoints
          }
        } as ProjectStructureAnalysis,
        metadata: {
          duration
        }
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'analyzeProjectStructure.error', '项目结构分析失败', {
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to analyze project structure: ${error.message}`
      };
    }
  }
};

/**
 * 统计目录数量
 */
function countDirectories(structure: DirectoryStructure): number {
  let count = 0;
  if (structure.type === 'directory') {
    count = 1;
    if (structure.children) {
      for (const child of structure.children) {
        count += countDirectories(child);
      }
    }
  }
  return count;
}

