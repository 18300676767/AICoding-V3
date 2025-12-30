/**
 * Workspace 快照服务
 * 
 * 生成和管理工作区快照
 */

import { ModuleContext } from '../../../core/types';
import { LocalServiceClient } from '../../../communication/local-service/client';
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

/**
 * 工作区快照
 */
export interface WorkspaceSnapshot {
  version: string;
  generatedAt: string;
  workspaceRoot: string;
  summaryText: string;
  overview: {
    totalFiles: number;
    codeFiles: number;
    docFiles: number;
    configFiles: number;
  };
  languages: Array<{
    name: string;
    fileCount: number;
    sampleFiles: string[];
  }>;
  dependencies: {
    npm?: {
      packageJson: string;
      dependencies: string[];
      devDependencies: string[];
      scripts: string[];
    };
    pip?: {
      requirements: string[];
    };
    poetry?: {
      pyproject: string;
      dependencies: string[];
      devDependencies: string[];
    };
  };
  importantFiles: string[];
  configFiles: string[];
  topDirectories: Array<{
    name: string;
    path: string;
    fileCount: number;
    directoryCount: number;
    sampleFiles: string[];
  }>;
}

/**
 * Workspace 快照服务类
 */
export class WorkspaceSnapshotService {
  private context: ModuleContext;
  private localServiceClient: LocalServiceClient | null = null;
  private vscode: typeof vscode;

  constructor(context: ModuleContext) {
    this.context = context;
    this.vscode = context.vscode;

    // 获取 Local Service 客户端
    try {
      this.localServiceClient = context.injector.get<LocalServiceClient>(
        'local-service-client'
      );
    } catch (error) {
      console.warn('[WorkspaceSnapshotService] Local Service client not available');
    }
  }

  /**
   * 生成工作区快照
   * @returns 工作区快照
   */
  async generateSnapshot(): Promise<WorkspaceSnapshot> {
    const workspaceRoot = this.getWorkspaceRoot();
    if (!workspaceRoot) {
      throw new Error('No workspace root found');
    }

    // 如果 Local Service 可用，使用它生成快照
    if (this.localServiceClient) {
      try {
        // 调用 Local Service 生成快照（需要实现相应的工具）
        // const result = await this.localServiceClient.executeTool('generate_workspace_snapshot', {
        //   workspace_root: workspaceRoot,
        // });
        // return result;
      } catch (error) {
        console.warn('[WorkspaceSnapshotService] Local Service snapshot generation failed, using local method:', error);
      }
    }

    // 回退到本地生成
    return this.generateSnapshotLocal(workspaceRoot);
  }

  /**
   * 本地生成快照
   * @param workspaceRoot 工作区根目录
   * @returns 工作区快照
   */
  private async generateSnapshotLocal(workspaceRoot: string): Promise<WorkspaceSnapshot> {
    const snapshot: WorkspaceSnapshot = {
      version: '1.0.0',
      generatedAt: new Date().toISOString(),
      workspaceRoot,
      summaryText: '',
      overview: {
        totalFiles: 0,
        codeFiles: 0,
        docFiles: 0,
        configFiles: 0,
      },
      languages: [],
      dependencies: {},
      importantFiles: [],
      configFiles: [],
      topDirectories: [],
    };

    // 扫描文件
    const files = await this.scanFiles(workspaceRoot);
    snapshot.overview.totalFiles = files.length;

    // 分类文件
    const codeFiles: string[] = [];
    const docFiles: string[] = [];
    const configFiles: string[] = [];

    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      if (this.isCodeFile(ext)) {
        codeFiles.push(file);
      } else if (this.isDocFile(ext)) {
        docFiles.push(file);
      } else if (this.isConfigFile(file)) {
        configFiles.push(file);
      }
    }

    snapshot.overview.codeFiles = codeFiles.length;
    snapshot.overview.docFiles = docFiles.length;
    snapshot.overview.configFiles = configFiles.length;

    // 分析语言
    snapshot.languages = this.analyzeLanguages(files);

    // 分析依赖
    snapshot.dependencies = await this.analyzeDependencies(workspaceRoot);

    // 重要文件
    snapshot.importantFiles = this.identifyImportantFiles(files);

    // 配置文件
    snapshot.configFiles = configFiles;

    // 顶级目录
    snapshot.topDirectories = this.analyzeTopDirectories(workspaceRoot, files);

    // 生成摘要
    snapshot.summaryText = this.generateSummary(snapshot);

    return snapshot;
  }

  /**
   * 扫描文件
   */
  private async scanFiles(dir: string, maxDepth: number = 3, currentDepth: number = 0): Promise<string[]> {
    if (currentDepth >= maxDepth) {
      return [];
    }

    const files: string[] = [];
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);

      // 跳过 node_modules、.git 等目录
      if (entry.isDirectory()) {
        if (['node_modules', '.git', '.vscode', 'dist', 'build', '.next'].includes(entry.name)) {
          continue;
        }
        const subFiles = await this.scanFiles(fullPath, maxDepth, currentDepth + 1);
        files.push(...subFiles);
      } else {
        files.push(fullPath);
      }
    }

    return files;
  }

  /**
   * 判断是否为代码文件
   */
  private isCodeFile(ext: string): boolean {
    const codeExts = ['.ts', '.js', '.tsx', '.jsx', '.py', '.java', '.cpp', '.c', '.go', '.rs', '.rb', '.php', '.swift', '.kt'];
    return codeExts.includes(ext);
  }

  /**
   * 判断是否为文档文件
   */
  private isDocFile(ext: string): boolean {
    const docExts = ['.md', '.txt', '.rst', '.doc', '.docx', '.pdf'];
    return docExts.includes(ext);
  }

  /**
   * 判断是否为配置文件
   */
  private isConfigFile(file: string): boolean {
    const configNames = ['package.json', 'tsconfig.json', 'webpack.config.js', 'docker-compose.yml', '.env', 'requirements.txt', 'pyproject.toml'];
    return configNames.some(name => file.endsWith(name));
  }

  /**
   * 分析语言
   */
  private analyzeLanguages(files: string[]): Array<{ name: string; fileCount: number; sampleFiles: string[] }> {
    const langMap: Map<string, { count: number; samples: string[] }> = new Map();

    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      const lang = this.getLanguageFromExt(ext);
      if (lang) {
        if (!langMap.has(lang)) {
          langMap.set(lang, { count: 0, samples: [] });
        }
        const entry = langMap.get(lang)!;
        entry.count++;
        if (entry.samples.length < 5) {
          entry.samples.push(file);
        }
      }
    }

    return Array.from(langMap.entries()).map(([name, data]) => ({
      name,
      fileCount: data.count,
      sampleFiles: data.samples,
    }));
  }

  /**
   * 从扩展名获取语言
   */
  private getLanguageFromExt(ext: string): string | null {
    const langMap: Record<string, string> = {
      '.ts': 'TypeScript',
      '.js': 'JavaScript',
      '.tsx': 'TypeScript',
      '.jsx': 'JavaScript',
      '.py': 'Python',
      '.java': 'Java',
      '.cpp': 'C++',
      '.c': 'C',
      '.go': 'Go',
      '.rs': 'Rust',
      '.rb': 'Ruby',
      '.php': 'PHP',
      '.swift': 'Swift',
      '.kt': 'Kotlin',
    };
    return langMap[ext] || null;
  }

  /**
   * 分析依赖
   */
  private async analyzeDependencies(workspaceRoot: string): Promise<WorkspaceSnapshot['dependencies']> {
    const deps: WorkspaceSnapshot['dependencies'] = {};

    // 检查 package.json
    const packageJsonPath = path.join(workspaceRoot, 'package.json');
    if (fs.existsSync(packageJsonPath)) {
      try {
        const packageJson = JSON.parse(await fs.promises.readFile(packageJsonPath, 'utf-8'));
        deps.npm = {
          packageJson: JSON.stringify(packageJson, null, 2),
          dependencies: Object.keys(packageJson.dependencies || {}),
          devDependencies: Object.keys(packageJson.devDependencies || {}),
          scripts: Object.keys(packageJson.scripts || {}),
        };
      } catch (error) {
        console.warn('[WorkspaceSnapshotService] Failed to parse package.json:', error);
      }
    }

    // 检查 requirements.txt
    const requirementsPath = path.join(workspaceRoot, 'requirements.txt');
    if (fs.existsSync(requirementsPath)) {
      try {
        const requirements = await fs.promises.readFile(requirementsPath, 'utf-8');
        deps.pip = {
          requirements: requirements.split('\n').filter(line => line.trim() && !line.startsWith('#'))
        };
      } catch (error) {
        console.warn('[WorkspaceSnapshotService] Failed to read requirements.txt:', error);
      }
    }

    // 检查 pyproject.toml
    const pyprojectPath = path.join(workspaceRoot, 'pyproject.toml');
    if (fs.existsSync(pyprojectPath)) {
      try {
        const pyproject = await fs.promises.readFile(pyprojectPath, 'utf-8');
        deps.poetry = {
          pyproject,
          dependencies: [],
          devDependencies: [],
        };
        // 简单解析（实际应该使用 toml 解析器）
        const depMatch = pyproject.match(/dependencies\s*=\s*\{([^}]+)\}/);
        if (depMatch) {
          deps.poetry.dependencies = depMatch[1].split('\n').filter(line => line.trim());
        }
      } catch (error) {
        console.warn('[WorkspaceSnapshotService] Failed to read pyproject.toml:', error);
      }
    }

    return deps;
  }

  /**
   * 识别重要文件
   */
  private identifyImportantFiles(files: string[]): string[] {
    const important: string[] = [];
    const importantPatterns = [
      /README/i,
      /LICENSE/i,
      /CHANGELOG/i,
      /CONTRIBUTING/i,
      /\.gitignore$/,
      /\.env/,
      /package\.json$/,
      /tsconfig\.json$/,
      /webpack\.config/,
      /docker-compose/,
    ];

    for (const file of files) {
      if (importantPatterns.some(pattern => pattern.test(file))) {
        important.push(file);
      }
    }

    return important.slice(0, 10); // 最多返回10个
  }

  /**
   * 分析顶级目录
   */
  private analyzeTopDirectories(workspaceRoot: string, files: string[]): Array<{
    name: string;
    path: string;
    fileCount: number;
    directoryCount: number;
    sampleFiles: string[];
  }> {
    const dirMap: Map<string, { files: string[]; dirs: Set<string> }> = new Map();

    for (const file of files) {
      const relPath = path.relative(workspaceRoot, file);
      const parts = relPath.split(path.sep);
      if (parts.length > 0) {
        const topDir = parts[0];
        if (!dirMap.has(topDir)) {
          dirMap.set(topDir, { files: [], dirs: new Set() });
        }
        const entry = dirMap.get(topDir)!;
        entry.files.push(file);
        if (parts.length > 1) {
          entry.dirs.add(parts[1]);
        }
      }
    }

    return Array.from(dirMap.entries())
      .map(([name, data]) => ({
        name,
        path: path.join(workspaceRoot, name),
        fileCount: data.files.length,
        directoryCount: data.dirs.size,
        sampleFiles: data.files.slice(0, 5),
      }))
      .sort((a, b) => b.fileCount - a.fileCount)
      .slice(0, 10);
  }

  /**
   * 生成摘要
   */
  private generateSummary(snapshot: WorkspaceSnapshot): string {
    const parts: string[] = [];

    parts.push(`工作区包含 ${snapshot.overview.totalFiles} 个文件`);
    parts.push(`代码文件: ${snapshot.overview.codeFiles}, 文档: ${snapshot.overview.docFiles}, 配置: ${snapshot.overview.configFiles}`);

    if (snapshot.languages.length > 0) {
      const langNames = snapshot.languages.map(l => l.name).join(', ');
      parts.push(`主要语言: ${langNames}`);
    }

    if (snapshot.dependencies.npm) {
      parts.push(`Node.js 项目，依赖: ${snapshot.dependencies.npm.dependencies.length} 个`);
    }

    if (snapshot.dependencies.pip || snapshot.dependencies.poetry) {
      parts.push(`Python 项目`);
    }

    return parts.join('。');
  }

  /**
   * 获取工作区根目录
   */
  private getWorkspaceRoot(): string | undefined {
    const folders = this.vscode.workspace.workspaceFolders;
    return folders?.[0]?.uri.fsPath;
  }
}

