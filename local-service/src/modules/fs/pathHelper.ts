/**
 * 路径辅助模块
 * 职责：智能路径建议、路径验证、项目结构分析
 */

import * as fs from 'fs/promises';
import * as path from 'path';

export interface PathSuggestion {
  path: string;
  reason: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface ProjectStructure {
  type: 'node' | 'python' | 'unknown';
  srcDir?: string;
  componentsDir?: string;
  testDir?: string;
  configFiles: string[];
}

/**
 * 分析项目结构
 */
export async function analyzeProjectStructure(workspaceRoot: string): Promise<ProjectStructure> {
  const structure: ProjectStructure = {
    type: 'unknown',
    configFiles: []
  };

  try {
    const files = await fs.readdir(workspaceRoot);
    
    // 检测项目类型
    if (files.includes('package.json')) {
      structure.type = 'node';
      try {
        const packageJson = JSON.parse(await fs.readFile(path.join(workspaceRoot, 'package.json'), 'utf-8'));
        
        // 检测常见的目录结构
        const commonDirs = ['src', 'lib', 'components', 'pages', 'utils', 'tests', 'test', '__tests__'];
        for (const dir of commonDirs) {
          try {
            const dirPath = path.join(workspaceRoot, dir);
            const stat = await fs.stat(dirPath);
            if (stat.isDirectory()) {
              if (dir === 'src' || dir === 'lib') {
                structure.srcDir = dir;
              } else if (dir === 'components' || dir === 'pages') {
                structure.componentsDir = dir;
              } else if (dir === 'tests' || dir === 'test' || dir === '__tests__') {
                structure.testDir = dir;
              }
            }
          } catch {
            // 目录不存在，忽略
          }
        }
      } catch {
        // 无法读取 package.json，忽略
      }
    } else if (files.includes('requirements.txt') || files.includes('setup.py') || files.includes('pyproject.toml')) {
      structure.type = 'python';
      try {
        const commonDirs = ['src', 'lib', 'app', 'tests', 'test'];
        for (const dir of commonDirs) {
          try {
            const dirPath = path.join(workspaceRoot, dir);
            const stat = await fs.stat(dirPath);
            if (stat.isDirectory()) {
              if (dir === 'src' || dir === 'lib' || dir === 'app') {
                structure.srcDir = dir;
              } else if (dir === 'tests' || dir === 'test') {
                structure.testDir = dir;
              }
            }
          } catch {
            // 目录不存在，忽略
          }
        }
      } catch {
        // 忽略错误
      }
    }

    // 收集配置文件
    const configFilePatterns = [
      'package.json', 'tsconfig.json', 'jsconfig.json',
      'requirements.txt', 'setup.py', 'pyproject.toml',
      '.gitignore', '.eslintrc', '.prettierrc'
    ];
    for (const configFile of configFilePatterns) {
      if (files.includes(configFile)) {
        structure.configFiles.push(configFile);
      }
    }
  } catch {
    // 无法读取目录，返回默认结构
  }

  return structure;
}

/**
 * 根据文件类型和项目结构建议路径
 */
export async function suggestPath(
  fileName: string,
  fileType: 'component' | 'util' | 'test' | 'config' | 'page' | 'api' | 'unknown',
  workspaceRoot: string,
  projectStructure?: ProjectStructure
): Promise<PathSuggestion[]> {
  const suggestions: PathSuggestion[] = [];

  // 如果没有项目结构信息，先分析
  if (!projectStructure) {
    projectStructure = await analyzeProjectStructure(workspaceRoot);
  }

  // 根据项目类型和文件类型生成建议
  if (projectStructure.type === 'node') {
    switch (fileType) {
      case 'component':
        if (projectStructure.componentsDir) {
          suggestions.push({
            path: path.join(projectStructure.componentsDir, fileName),
            reason: `符合项目结构：${projectStructure.componentsDir} 目录`,
            confidence: 'high'
          });
        }
        if (projectStructure.srcDir) {
          suggestions.push({
            path: path.join(projectStructure.srcDir, 'components', fileName),
            reason: `在 ${projectStructure.srcDir} 下创建 components 目录`,
            confidence: 'medium'
          });
        }
        suggestions.push({
          path: path.join('src', 'components', fileName),
          reason: '标准 Node.js 项目结构',
          confidence: 'low'
        });
        break;

      case 'util':
        if (projectStructure.srcDir) {
          suggestions.push({
            path: path.join(projectStructure.srcDir, 'utils', fileName),
            reason: `符合项目结构：${projectStructure.srcDir}/utils`,
            confidence: 'high'
          });
        }
        suggestions.push({
          path: path.join('src', 'utils', fileName),
          reason: '标准工具目录',
          confidence: 'medium'
        });
        break;

      case 'test':
        if (projectStructure.testDir) {
          suggestions.push({
            path: path.join(projectStructure.testDir, fileName),
            reason: `符合项目结构：${projectStructure.testDir} 目录`,
            confidence: 'high'
          });
        }
        if (projectStructure.srcDir) {
          // 尝试在同级目录找测试文件
          const srcFile = fileName.replace(/\.test\.|\.spec\./, '.');
          suggestions.push({
            path: path.join(projectStructure.srcDir, srcFile.replace(/\.(ts|js|tsx|jsx)$/, '.test.$1')),
            reason: '测试文件与源文件同级',
            confidence: 'medium'
          });
        }
        suggestions.push({
          path: path.join('tests', fileName),
          reason: '标准测试目录',
          confidence: 'low'
        });
        break;

      case 'page':
        if (projectStructure.componentsDir) {
          suggestions.push({
            path: path.join(projectStructure.componentsDir, 'pages', fileName),
            reason: `符合项目结构：${projectStructure.componentsDir}/pages`,
            confidence: 'high'
          });
        }
        suggestions.push({
          path: path.join('src', 'pages', fileName),
          reason: '标准页面目录',
          confidence: 'medium'
        });
        break;

      case 'api':
        if (projectStructure.srcDir) {
          suggestions.push({
            path: path.join(projectStructure.srcDir, 'api', fileName),
            reason: `符合项目结构：${projectStructure.srcDir}/api`,
            confidence: 'high'
          });
        }
        suggestions.push({
          path: path.join('src', 'api', fileName),
          reason: '标准 API 目录',
          confidence: 'medium'
        });
        break;

      default:
        if (projectStructure.srcDir) {
          suggestions.push({
            path: path.join(projectStructure.srcDir, fileName),
            reason: `符合项目结构：${projectStructure.srcDir} 目录`,
            confidence: 'high'
          });
        }
        suggestions.push({
          path: fileName,
          reason: '项目根目录',
          confidence: 'low'
        });
    }
  } else if (projectStructure.type === 'python') {
    switch (fileType) {
      case 'util':
        if (projectStructure.srcDir) {
          suggestions.push({
            path: path.join(projectStructure.srcDir, 'utils', fileName),
            reason: `符合项目结构：${projectStructure.srcDir}/utils`,
            confidence: 'high'
          });
        }
        suggestions.push({
          path: path.join('src', 'utils', fileName),
          reason: '标准工具目录',
          confidence: 'medium'
        });
        break;

      case 'test':
        if (projectStructure.testDir) {
          suggestions.push({
            path: path.join(projectStructure.testDir, fileName),
            reason: `符合项目结构：${projectStructure.testDir} 目录`,
            confidence: 'high'
          });
        }
        suggestions.push({
          path: path.join('tests', fileName),
          reason: '标准测试目录',
          confidence: 'medium'
        });
        break;

      default:
        if (projectStructure.srcDir) {
          suggestions.push({
            path: path.join(projectStructure.srcDir, fileName),
            reason: `符合项目结构：${projectStructure.srcDir} 目录`,
            confidence: 'high'
          });
        }
        suggestions.push({
          path: fileName,
          reason: '项目根目录',
          confidence: 'low'
        });
    }
  } else {
    // 未知项目类型，使用通用建议
    suggestions.push({
      path: path.join('src', fileName),
      reason: '通用 src 目录',
      confidence: 'medium'
    });
    suggestions.push({
      path: fileName,
      reason: '项目根目录',
      confidence: 'low'
    });
  }

  return suggestions;
}

/**
 * 验证路径是否符合项目约定
 */
export async function validatePathConvention(
  filePath: string,
  workspaceRoot: string,
  projectStructure?: ProjectStructure
): Promise<{ valid: boolean; warnings: string[] }> {
  const warnings: string[] = [];

  if (!projectStructure) {
    projectStructure = await analyzeProjectStructure(workspaceRoot);
  }

  const normalizedPath = path.normalize(filePath);
  const pathParts = normalizedPath.split(path.sep);

  // 检查是否在根目录（通常不推荐）
  if (pathParts.length === 1 && !normalizedPath.startsWith('.')) {
    warnings.push('文件位于项目根目录，建议放在 src 或 lib 目录下');
  }

  // 检查是否在 node_modules 或其他不应该的位置
  if (pathParts.includes('node_modules') || 
      pathParts.includes('.git') || 
      pathParts.includes('dist') ||
      pathParts.includes('build')) {
    return { valid: false, warnings: ['路径包含不应该创建文件的目录'] };
  }

  // 对于 Node.js 项目，检查是否在 src 目录下
  if (projectStructure.type === 'node' && projectStructure.srcDir) {
    if (!normalizedPath.startsWith(projectStructure.srcDir + path.sep) && 
        !normalizedPath.startsWith('.' + path.sep + projectStructure.srcDir + path.sep)) {
      warnings.push(`建议将文件放在 ${projectStructure.srcDir} 目录下`);
    }
  }

  // 对于 Python 项目，检查是否在 src 或 app 目录下
  if (projectStructure.type === 'python' && projectStructure.srcDir) {
    if (!normalizedPath.startsWith(projectStructure.srcDir + path.sep) && 
        !normalizedPath.startsWith('.' + path.sep + projectStructure.srcDir + path.sep)) {
      warnings.push(`建议将文件放在 ${projectStructure.srcDir} 目录下`);
    }
  }

  return { valid: true, warnings };
}

/**
 * 从文件名推断文件类型
 */
export function inferFileType(fileName: string): 'component' | 'util' | 'test' | 'config' | 'page' | 'api' | 'unknown' {
  const lowerName = fileName.toLowerCase();
  
  if (lowerName.includes('.test.') || lowerName.includes('.spec.')) {
    return 'test';
  }
  
  if (lowerName.includes('component') || lowerName.includes('comp')) {
    return 'component';
  }
  
  if (lowerName.includes('util') || lowerName.includes('helper') || lowerName.includes('tool')) {
    return 'util';
  }
  
  if (lowerName.includes('page') || lowerName.includes('view')) {
    return 'page';
  }
  
  if (lowerName.includes('api') || lowerName.includes('route') || lowerName.includes('endpoint')) {
    return 'api';
  }
  
  if (lowerName.includes('config') || lowerName.includes('setting')) {
    return 'config';
  }
  
  return 'unknown';
}

