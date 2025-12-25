import { Dirent } from 'fs';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as toml from 'toml';

const SNAPSHOT_VERSION = '1.0.0';
const MAX_FILES = 5000;
const MAX_LANGUAGE_SAMPLES = 5;
const MAX_DIRECTORY_SAMPLES = 5;

const IGNORED_DIRECTORIES = new Set([
  '.git',
  '.svn',
  '.hg',
  '.idea',
  '.vscode',
  'node_modules',
  'bower_components',
  '.yarn',
  '.pnpm-store',
  'vendor',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  '.sass-cache',
  '.parcel-cache',
  '.next',
  '.nuxt',
  '.cache',
  '.gradle',
  'dist',
  'build',
  'out',
  'coverage'
]);

const LANGUAGE_EXTENSIONS = new Map<string, string>([
  ['.ts', 'TypeScript'],
  ['.tsx', 'TypeScript'],
  ['.js', 'JavaScript'],
  ['.jsx', 'JavaScript'],
  ['.mjs', 'JavaScript'],
  ['.cjs', 'JavaScript'],
  ['.py', 'Python'],
  ['.java', 'Java'],
  ['.kt', 'Kotlin'],
  ['.go', 'Go'],
  ['.rs', 'Rust'],
  ['.cs', 'C#'],
  ['.cpp', 'C++'],
  ['.cc', 'C++'],
  ['.cxx', 'C++'],
  ['.c', 'C'],
  ['.h', 'C/C++ Header'],
  ['.hpp', 'C++ Header'],
  ['.swift', 'Swift'],
  ['.php', 'PHP'],
  ['.rb', 'Ruby'],
  ['.scala', 'Scala'],
  ['.hs', 'Haskell'],
  ['.lua', 'Lua'],
  ['.dart', 'Dart'],
  ['.sh', 'Shell'],
  ['.bash', 'Shell'],
  ['.ps1', 'PowerShell'],
  ['.sql', 'SQL']
]);

const DOC_EXTENSIONS = new Set(['.md', '.mdx', '.rst', '.adoc', '.txt']);
const CONFIG_EXTENSIONS = new Set([
  '.json',
  '.jsonc',
  '.yaml',
  '.yml',
  '.toml',
  '.ini',
  '.cfg',
  '.conf'
]);

export interface SnapshotLanguageInfo {
  name: string;
  fileCount: number;
  sampleFiles: string[];
}

export interface SnapshotDependencyInfo {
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
}

export interface SnapshotTopDirectory {
  name: string;
  path: string;
  fileCount: number;
  directoryCount: number;
  sampleFiles: string[];
}

export interface ProjectSnapshot {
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
  languages: SnapshotLanguageInfo[];
  dependencies: SnapshotDependencyInfo;
  importantFiles: string[];
  configFiles: string[];
  topDirectories: SnapshotTopDirectory[];
}

interface ScanOptions {
  maxFiles?: number;
}

interface TraversalState {
  totalFiles: number;
  codeFiles: number;
  docFiles: number;
  configFileCount: number;
  languages: Map<string, SnapshotLanguageInfo>;
  importantFiles: Set<string>;
  configFilePaths: Set<string>;
  topDirectoryMap: Map<
    string,
    {
      name: string;
      path: string;
      fileCount: number;
      directoryCount: number;
      sampleFiles: string[];
    }
  >;
}

export interface SnapshotResult {
  snapshot: ProjectSnapshot;
  outputPath?: string;
}

export async function generateProjectSnapshot(
  workspaceRoot: string,
  options: ScanOptions = {}
): Promise<ProjectSnapshot> {
  const normalizedRoot = path.resolve(workspaceRoot);
  const state: TraversalState = {
    totalFiles: 0,
    codeFiles: 0,
    docFiles: 0,
    configFileCount: 0,
    languages: new Map(),
    importantFiles: new Set(),
    configFilePaths: new Set(),
    topDirectoryMap: new Map()
  };

  const maxFiles = options.maxFiles ?? MAX_FILES;

  await traverseDirectory(normalizedRoot, normalizedRoot, state, {
    maxFiles
  });

  const dependencies = await collectDependencies(normalizedRoot);

  const languageList = Array.from(state.languages.values()).sort(
    (a, b) => b.fileCount - a.fileCount
  );

  const topDirectories = Array.from(state.topDirectoryMap.values())
    .sort((a, b) => b.fileCount - a.fileCount)
    .slice(0, 10);

  const summaryText = buildSummaryText(state, languageList, dependencies, topDirectories);

  return {
    version: SNAPSHOT_VERSION,
    generatedAt: new Date().toISOString(),
    workspaceRoot: normalizedRoot,
    summaryText,
    overview: {
      totalFiles: state.totalFiles,
      codeFiles: state.codeFiles,
      docFiles: state.docFiles,
      configFiles: state.configFileCount
    },
    languages: languageList,
    dependencies,
    importantFiles: Array.from(state.importantFiles).sort(),
    configFiles: Array.from(state.configFilePaths).sort(),
    topDirectories
  };
}

export async function saveProjectSnapshot(
  snapshot: ProjectSnapshot,
  workspaceRoot: string,
  relativeOutputPath = '.aicoding/project-snapshot.json'
): Promise<string> {
  const outputPath = path.resolve(workspaceRoot, relativeOutputPath);
  const outputDir = path.dirname(outputPath);
  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(snapshot, null, 2), 'utf-8');
  return outputPath;
}

export async function loadProjectSnapshot(
  workspaceRoot: string,
  relativePath = '.aicoding/project-snapshot.json'
): Promise<ProjectSnapshot | null> {
  const filePath = path.resolve(workspaceRoot, relativePath);
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const data = JSON.parse(raw) as ProjectSnapshot;
    return data;
  } catch {
    return null;
  }
}

// 加载新的 env-snapshot.json（由 extension 生成）
export interface EnvSnapshot {
  generatedAt: string;
  workspaceRoot: string;
  os: {
    platform: NodeJS.Platform;
    release: string;
    arch: string;
    homedir: string;
    shell: string;
    lineEnding: 'CRLF' | 'LF';
    pathSeparator: string;
    packageManagers: {
      npm: boolean;
      pnpm: boolean;
      yarn: boolean;
    };
  };
  project: {
    name?: string;
    version?: string;
    packageJsonPath?: string;
    lockFiles: string[];
    scripts: Partial<Record<'build' | 'test' | 'lint' | 'format', string>>;
    depsCount?: {
      dependencies?: number;
      devDependencies?: number;
    };
    lintConfigs: string[];
    formatConfigs: string[];
    configFiles: string[];
    docs: Array<{
      path: string;
      preview: string;
    }>;
    docChunks: Array<{
      path: string;
      index: number;
      text: string;
    }>;
    dependencyGraph: Array<{
      file: string;
      imports: string[];
    }>;
    fileList: Array<{
      path: string;
      size: number;
    }>;
  };
  summary: {
    totalFiles: number;
    ignored: string[];
  };
}

export async function loadEnvSnapshot(workspaceRoot: string): Promise<EnvSnapshot | null> {
  const filePath = path.resolve(workspaceRoot, 'env-snapshot.json');
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const data = JSON.parse(raw) as EnvSnapshot;
    return data;
  } catch {
    return null;
  }
}

async function traverseDirectory(
  targetPath: string,
  workspaceRoot: string,
  state: TraversalState,
  options: Required<ScanOptions>
) {
  if (state.totalFiles >= options.maxFiles) {
    return;
  }

  let entries: Dirent[];
  try {
    entries = await fs.readdir(targetPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (state.totalFiles >= options.maxFiles) {
      break;
    }

    const fullPath = path.join(targetPath, entry.name);
    const relativePath = path.relative(workspaceRoot, fullPath);

    if (entry.isDirectory()) {
      if (IGNORED_DIRECTORIES.has(entry.name)) {
        continue;
      }

      updateTopDirectory(relativePath, state, true);
      await traverseDirectory(fullPath, workspaceRoot, state, options);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    state.totalFiles += 1;
    updateTopDirectory(relativePath, state, false);
    categorizeFile(relativePath, state);
    trackImportantFiles(relativePath, state);
  }
}

function updateTopDirectory(relativePath: string, state: TraversalState, isDirectory: boolean) {
  const segments = relativePath.split(path.sep).filter(Boolean);
  if (segments.length === 0) {
    return;
  }

  const topName = segments[0];
  const topPath = topName;
  const record = state.topDirectoryMap.get(topName) ?? {
    name: topName,
    path: topPath,
    fileCount: 0,
    directoryCount: 0,
    sampleFiles: []
  };

  if (isDirectory) {
    record.directoryCount += 1;
  } else {
    record.fileCount += 1;
    if (record.sampleFiles.length < MAX_DIRECTORY_SAMPLES) {
      record.sampleFiles.push(relativePath);
    }
  }

  state.topDirectoryMap.set(topName, record);
}

function categorizeFile(relativePath: string, state: TraversalState) {
  const ext = path.extname(relativePath).toLowerCase();
  const language = LANGUAGE_EXTENSIONS.get(ext);

  if (language) {
    state.codeFiles += 1;
    const info =
      state.languages.get(language) ?? {
        name: language,
        fileCount: 0,
        sampleFiles: []
      };
    info.fileCount += 1;
    if (info.sampleFiles.length < MAX_LANGUAGE_SAMPLES) {
      info.sampleFiles.push(relativePath);
    }
    state.languages.set(language, info);
    return;
  }

  if (DOC_EXTENSIONS.has(ext)) {
    state.docFiles += 1;
    return;
  }

  if (CONFIG_EXTENSIONS.has(ext) || relativePath.endsWith('.env')) {
    state.configFileCount += 1;
    state.configFilePaths.add(relativePath);
    return;
  }
}

function trackImportantFiles(relativePath: string, state: TraversalState) {
  const lower = relativePath.toLowerCase();
  if (lower.endsWith('readme.md') || lower === 'readme' || lower === 'readme.txt') {
    state.importantFiles.add(relativePath);
  }
  if (lower.endsWith('license') || lower.endsWith('license.md')) {
    state.importantFiles.add(relativePath);
  }
  if (lower.endsWith('dockerfile') || lower.endsWith('docker-compose.yml')) {
    state.importantFiles.add(relativePath);
  }
  if (lower.endsWith('package.json') || lower.endsWith('pyproject.toml')) {
    state.importantFiles.add(relativePath);
  }
}

async function collectDependencies(workspaceRoot: string): Promise<SnapshotDependencyInfo> {
  const result: SnapshotDependencyInfo = {};

  const packageJsonPath = path.join(workspaceRoot, 'package.json');
  if (await fileExists(packageJsonPath)) {
    try {
      const raw = await fs.readFile(packageJsonPath, 'utf-8');
      const pkg = JSON.parse(raw);
      result.npm = {
        packageJson: path.relative(workspaceRoot, packageJsonPath),
        dependencies: Object.keys(pkg.dependencies || {}),
        devDependencies: Object.keys(pkg.devDependencies || {}),
        scripts: Object.keys(pkg.scripts || {})
      };
    } catch (error) {
      console.warn('[snapshot] Failed to parse package.json:', error);
    }
  }

  const requirementsPath = path.join(workspaceRoot, 'requirements.txt');
  if (await fileExists(requirementsPath)) {
    try {
      const raw = await fs.readFile(requirementsPath, 'utf-8');
      const lines = raw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'));
      result.pip = {
        requirements: lines
      };
    } catch (error) {
      console.warn('[snapshot] Failed to parse requirements.txt:', error);
    }
  }

  const pyProjectPath = path.join(workspaceRoot, 'pyproject.toml');
  if (await fileExists(pyProjectPath)) {
    try {
      const raw = await fs.readFile(pyProjectPath, 'utf-8');
      const data = toml.parse(raw) as any;
      const dependenciesSet = new Set<string>();
      const devDependenciesSet = new Set<string>();

      if (Array.isArray(data?.project?.dependencies)) {
        data.project.dependencies.forEach((item: any) => dependenciesSet.add(String(item)));
      }

      const projectOptionalDeps = data?.project?.['optional-dependencies'];
      if (projectOptionalDeps && typeof projectOptionalDeps === 'object') {
        Object.values(projectOptionalDeps).forEach((value: any) => {
          if (Array.isArray(value)) {
            value.forEach((item: any) => dependenciesSet.add(String(item)));
          }
        });
      }

      const poetryDeps = data?.tool?.poetry?.dependencies;
      if (poetryDeps && typeof poetryDeps === 'object') {
        Object.entries(poetryDeps).forEach(([name, value]) => {
          if (name.toLowerCase() === 'python') {
            return;
          }
          dependenciesSet.add(`${name} ${formatDependencyValue(value)}`.trim());
        });
      }

      const poetryDevDeps = data?.tool?.poetry?.['dev-dependencies'];
      if (poetryDevDeps && typeof poetryDevDeps === 'object') {
        Object.entries(poetryDevDeps).forEach(([name, value]) => {
          devDependenciesSet.add(`${name} ${formatDependencyValue(value)}`.trim());
        });
      }

      result.poetry = {
        pyproject: path.relative(workspaceRoot, pyProjectPath),
        dependencies: Array.from(dependenciesSet),
        devDependencies: Array.from(devDependenciesSet)
      };
    } catch (error) {
      console.warn('[snapshot] Failed to parse pyproject.toml:', error);
    }
  }

  return result;
}

function formatDependencyValue(value: any): string {
  if (!value) {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(formatDependencyValue).join(', ');
  }
  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([key, val]) => `${key} ${formatDependencyValue(val)}`.trim())
      .join(', ');
  }
  return String(value);
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

function buildSummaryText(
  state: TraversalState,
  languages: SnapshotLanguageInfo[],
  dependencies: SnapshotDependencyInfo,
  directories: SnapshotTopDirectory[]
): string {
  const lines: string[] = [];

  lines.push(
    `检测到 ${state.totalFiles} 个文件，其中文件类型：代码 ${state.codeFiles} 个，文档 ${state.docFiles} 个，配置 ${state.configFileCount} 个。`
  );

  if (languages.length > 0) {
    const langSummary = languages
      .slice(0, 5)
      .map((lang) => `${lang.name} (${lang.fileCount})`)
      .join('，');
    lines.push(`主要编程语言：${langSummary}。`);
  } else {
    lines.push('未检测到主要编程语言（可能是纯文档或配置项目）。');
  }

  if (dependencies.npm || dependencies.pip || dependencies.poetry) {
    const depSummary: string[] = [];
    if (dependencies.npm) {
      depSummary.push(
        `npm (${dependencies.npm.dependencies.length} 个依赖，${dependencies.npm.devDependencies.length} 个开发依赖)`
      );
    }
    if (dependencies.pip) {
      depSummary.push(`pip (${dependencies.pip.requirements.length} 条 requirements)`);
    }
    if (dependencies.poetry) {
      depSummary.push(
        `poetry (${dependencies.poetry.dependencies.length} 个依赖，${dependencies.poetry.devDependencies.length} 个开发依赖)`
      );
    }
    lines.push(`依赖管理：${depSummary.join('；')}。`);
  } else {
    lines.push('未检测到依赖管理文件。');
  }

  if (directories.length > 0) {
    const dirSummary = directories
      .slice(0, 5)
      .map((dir) => `${dir.name} (${dir.fileCount} 文件/${dir.directoryCount} 目录)`)
      .join('，');
    lines.push(`主要目录：${dirSummary}。`);
  }

  return lines.join('\n');
}


