import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as vscode from 'vscode';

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

const DEFAULT_IGNORES = ['**/node_modules/**', '**/.git/**', '**/.vscode/**', '**/.idea/**', '**/dist/**', '**/out/**'];

/**
 * 检查现有快照是否需要刷新
 */
export async function shouldRefreshSnapshot(workspaceRoot: string): Promise<boolean> {
  const snapshotPath = path.join(workspaceRoot, 'env-snapshot.json');
  
  // 如果快照不存在，需要生成
  if (!fs.existsSync(snapshotPath)) {
    return true;
  }

  try {
    const snapshotContent = await fs.promises.readFile(snapshotPath, 'utf-8');
    const snapshot: EnvSnapshot = JSON.parse(snapshotContent);
    
    // 检查快照的生成时间（如果超过1小时，强制刷新）
    const generatedAt = new Date(snapshot.generatedAt);
    const now = new Date();
    const hoursSinceGeneration = (now.getTime() - generatedAt.getTime()) / (1000 * 60 * 60);
    
    if (hoursSinceGeneration > 1) {
      console.log(`[EnvSnapshot] Snapshot is ${hoursSinceGeneration.toFixed(2)} hours old, refreshing...`);
      return true;
    }

    // 检查文件列表是否匹配（快速检查：比较文件总数）
    try {
      const currentFiles = await vscode.workspace.findFiles('**/*', `{${DEFAULT_IGNORES.join(',')}}`);
      const currentFileCount = currentFiles.length;
      const snapshotFileCount = snapshot.summary.totalFiles;
      
      // 如果文件数量差异超过10%，可能需要刷新
      const diff = Math.abs(currentFileCount - snapshotFileCount);
      const diffPercent = snapshotFileCount > 0 ? (diff / snapshotFileCount) * 100 : 100;
      
      if (diffPercent > 10) {
        console.log(`[EnvSnapshot] File count mismatch: snapshot=${snapshotFileCount}, current=${currentFileCount}, refreshing...`);
        return true;
      }

      // 检查关键文件是否存在（package.json, tsconfig.json 等）
      const keyFiles = ['package.json', 'tsconfig.json', 'README.md'];
      for (const keyFile of keyFiles) {
        const keyFilePath = path.join(workspaceRoot, keyFile);
        const exists = fs.existsSync(keyFilePath);
        const inSnapshot = snapshot.project.fileList.some(f => f.path === keyFile);
        
        if (exists !== inSnapshot) {
          console.log(`[EnvSnapshot] Key file ${keyFile} ${exists ? 'exists' : 'missing'} but ${inSnapshot ? 'in' : 'not in'} snapshot, refreshing...`);
          return true;
        }
      }
    } catch (error) {
      // 如果检查失败，保守起见，刷新快照
      console.warn('[EnvSnapshot] Failed to check file list, refreshing...', error);
      return true;
    }

    return false;
  } catch (error) {
    // 如果读取失败，需要重新生成
    console.warn('[EnvSnapshot] Failed to read snapshot, refreshing...', error);
    return true;
  }
}

export async function generateEnvSnapshot(workspaceRoot: string): Promise<EnvSnapshot> {
  const snapshot: EnvSnapshot = {
    generatedAt: new Date().toISOString(),
    workspaceRoot,
    os: {
      platform: os.platform(),
      release: os.release(),
      arch: os.arch(),
      homedir: os.homedir(),
      shell: process.env.SHELL || process.env.ComSpec || '',
      lineEnding: os.platform() === 'win32' ? 'CRLF' : 'LF',
      pathSeparator: path.sep,
      packageManagers: {
        npm: fs.existsSync(path.join(workspaceRoot, 'package-lock.json')),
        pnpm: fs.existsSync(path.join(workspaceRoot, 'pnpm-lock.yaml')),
        yarn: fs.existsSync(path.join(workspaceRoot, 'yarn.lock')),
      },
    },
    project: {
      lockFiles: [],
      scripts: {},
      lintConfigs: [],
      formatConfigs: [],
      configFiles: [],
      docs: [],
      docChunks: [],
      dependencyGraph: [],
      fileList: [],
    },
    summary: {
      totalFiles: 0,
      ignored: DEFAULT_IGNORES,
    },
  };

  // Detect package.json
  const pkgPath = path.join(workspaceRoot, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(await fs.promises.readFile(pkgPath, 'utf-8'));
      snapshot.project.name = pkg.name;
      snapshot.project.version = pkg.version;
      snapshot.project.packageJsonPath = pkgPath;
      snapshot.project.scripts = {
        build: pkg.scripts?.build,
        test: pkg.scripts?.test,
        lint: pkg.scripts?.lint,
        format: pkg.scripts?.format,
      };
      snapshot.project.depsCount = {
        dependencies: pkg.dependencies ? Object.keys(pkg.dependencies).length : 0,
        devDependencies: pkg.devDependencies ? Object.keys(pkg.devDependencies).length : 0,
      };
    } catch (error) {
      console.warn('[EnvSnapshot] Failed to read package.json', error);
    }
  }

  // Lock files
  ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'poetry.lock'].forEach((file) => {
    if (fs.existsSync(path.join(workspaceRoot, file))) {
      snapshot.project.lockFiles.push(file);
    }
  });

  // Lint / format configs
  const lintCandidates = ['.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yaml', '.eslintrc.yml'];
  const formatCandidates = ['.prettierrc', '.prettierrc.js', '.prettierrc.cjs', '.prettierrc.json', '.prettierrc.yaml', '.prettierrc.yml', '.editorconfig'];
  lintCandidates.forEach((file) => {
    if (fs.existsSync(path.join(workspaceRoot, file))) {
      snapshot.project.lintConfigs.push(file);
    }
  });
  formatCandidates.forEach((file) => {
    if (fs.existsSync(path.join(workspaceRoot, file))) {
      snapshot.project.formatConfigs.push(file);
    }
  });

  // Common config files
  ['tsconfig.json', 'pyproject.toml', 'webpack.config.js', 'vite.config.ts', 'vite.config.js', 'babel.config.js'].forEach((file) => {
    if (fs.existsSync(path.join(workspaceRoot, file))) {
      snapshot.project.configFiles.push(file);
    }
  });

  // File count (coarse)
  try {
    const files = await vscode.workspace.findFiles('**/*', `{${DEFAULT_IGNORES.join(',')}}`);
    snapshot.summary.totalFiles = files.length;
  } catch (error) {
    console.warn('[EnvSnapshot] Failed to count files', error);
  }

  // File list (lightweight, with size, limited by config)
  try {
    const maxFileList = vscode.workspace.getConfiguration('aicoding').get<number>('envSnapshot.maxFileList', 2000);
    const files = await vscode.workspace.findFiles('**/*', `{${DEFAULT_IGNORES.join(',')}}`, maxFileList);
    for (const uri of files) {
      try {
        const st = await fs.promises.stat(uri.fsPath);
        if (st.isFile()) {
          snapshot.project.fileList.push({
            path: path.relative(workspaceRoot, uri.fsPath).replace(/\\/g, '/'),
            size: st.size,
          });
        }
      } catch {
        // ignore individual file errors
      }
    }
  } catch (err) {
    console.warn('[EnvSnapshot] Failed to build file list', err);
  }

  // README / 文档预览（轻量）
  try {
    const docFiles = await vscode.workspace.findFiles('**/{README,README.*,*.md}', `{${DEFAULT_IGNORES.join(',')}}`, 10);
    for (const uri of docFiles) {
      try {
        const content = await fs.promises.readFile(uri.fsPath, 'utf-8');
        const preview = content.slice(0, 500).replace(/\n{3,}/g, '\n\n');
        snapshot.project.docs.push({
          path: path.relative(workspaceRoot, uri.fsPath).replace(/\\/g, '/'),
          preview,
        });

        // 文档分块（用于 RAG）
        const docChunkMaxDocs = vscode.workspace.getConfiguration('aicoding').get<number>('envSnapshot.docChunkMaxDocs', 5);
        const docChunkMaxChunksPerDoc = vscode.workspace.getConfiguration('aicoding').get<number>('envSnapshot.docChunkMaxChunksPerDoc', 10);
        const docChunkSize = vscode.workspace.getConfiguration('aicoding').get<number>('envSnapshot.docChunkSize', 1000);
        if (snapshot.project.docs.length <= docChunkMaxDocs) {
          const chunks = chunkText(content, docChunkSize, docChunkMaxChunksPerDoc);
          chunks.forEach((chunk, idx) => {
            snapshot.project.docChunks.push({
              path: path.relative(workspaceRoot, uri.fsPath).replace(/\\/g, '/'),
              index: idx,
              text: chunk,
            });
          });
        }
      } catch (err) {
        console.warn('[EnvSnapshot] Failed to read doc', uri.fsPath, err);
      }
    }
  } catch (err) {
    console.warn('[EnvSnapshot] Failed to find docs', err);
  }

  // 依赖/调用关系（文件级导入关系，轻量版，仅 ts/tsx/js/jsx，限额防止过大开销）
  try {
    const maxGraphFiles = vscode.workspace.getConfiguration('aicoding').get<number>('envSnapshot.maxGraphFiles', 500);
    const graphFiles = await vscode.workspace.findFiles('**/*.{ts,tsx,js,jsx}', `{${DEFAULT_IGNORES.join(',')}}`, maxGraphFiles);
    for (const uri of graphFiles) {
      try {
        const rel = path.relative(workspaceRoot, uri.fsPath);
        const content = await fs.promises.readFile(uri.fsPath, 'utf-8');
        const imports = extractImports(content, uri.fsPath, workspaceRoot);
        snapshot.project.dependencyGraph.push({
          file: rel,
          imports,
        });
      } catch (err) {
        console.warn('[EnvSnapshot] Failed to parse imports', uri.fsPath, err);
      }
    }
  } catch (err) {
    console.warn('[EnvSnapshot] Failed to build dependency graph', err);
  }

  // Write snapshot file
  const snapshotPath = path.join(workspaceRoot, 'env-snapshot.json');
  try {
    await fs.promises.writeFile(snapshotPath, JSON.stringify(snapshot, null, 2), 'utf-8');
  } catch (error) {
    console.warn('[EnvSnapshot] Failed to write env-snapshot.json', error);
    throw error;
  }

  return snapshot;
}

// 提取导入（相对路径解析到 workspace 内，忽略第三方包名）
function extractImports(content: string, filePath: string, workspaceRoot: string): string[] {
  const results = new Set<string>();
  const importRegex = /import[\s\S]*?from\s+['"]([^'"]+)['"]/g;
  const requireRegex = /require\(\s*['"]([^'"]+)['"]\s*\)/g;
  const matches = [...content.matchAll(importRegex), ...content.matchAll(requireRegex)];
  for (const m of matches) {
    const spec = m[1];
    if (!spec) continue;
    // 只保留相对路径导入
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const resolved = path.resolve(path.dirname(filePath), spec);
      const rel = path.relative(workspaceRoot, resolved);
      // 仅记录工作区内文件
      if (!rel.startsWith('..')) {
        results.add(rel.replace(/\\/g, '/'));
      }
    }
  }
  return Array.from(results);
}

function chunkText(text: string, size: number, maxChunks: number): string[] {
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length && chunks.length < maxChunks) {
    chunks.push(text.slice(i, i + size));
    i += size;
  }
  return chunks;
}
