/**
 * VS Code API Mock
 * 
 * 提供完整的 VS Code API Mock 实现，用于测试环境
 */

// Mock Configuration
const configMap: Record<string, any> = {
  // 相对键（用于 getConfiguration('aicoding').get('localService.url')）
  'localService.url': 'http://localhost:3001',
  'localService.timeout': 30000,
  'localService.enableWebSocket': false,
  'remoteService.url': 'http://localhost:8001',
  'remoteService.apiKey': undefined,
  'remoteService.timeout': 60000,
  'remoteService.wsURL': 'ws://localhost:8001/ws',
  'remoteService.enableWebSocket': true,
  // 绝对键（用于 getConfiguration().get('aicoding.localService.url')）
  'aicoding.localService.url': 'http://localhost:3001',
  'aicoding.localService.timeout': 30000,
  'aicoding.localService.enableWebSocket': false,
  'aicoding.remoteService.url': 'http://localhost:8001',
  'aicoding.remoteService.apiKey': undefined,
  'aicoding.remoteService.timeout': 60000,
  'aicoding.remoteService.wsURL': 'ws://localhost:8001/ws',
  'aicoding.remoteService.enableWebSocket': true,
};

const mockConfiguration = {
  get: (key: string, defaultValue?: any) => {
    // 返回默认配置值
    // 支持相对键（当调用 getConfiguration('aicoding') 时）和绝对键
    return configMap[key] !== undefined ? configMap[key] : defaultValue;
  },
  update: jest.fn(),
  has: jest.fn(),
  inspect: jest.fn(),
};

// Mock WorkspaceFolder
const mockWorkspaceFolder = {
  uri: {
    fsPath: '/mock/workspace',
    path: '/mock/workspace',
    scheme: 'file',
    authority: '',
    query: '',
    fragment: '',
    toString: jest.fn(() => 'file:///mock/workspace'),
    toJSON: jest.fn(),
  },
  name: 'mock-workspace',
  index: 0,
};

export const window = {
  showInformationMessage: jest.fn().mockResolvedValue(undefined),
  showWarningMessage: jest.fn().mockResolvedValue(undefined),
  showErrorMessage: jest.fn().mockResolvedValue(undefined),
  showInputBox: jest.fn().mockResolvedValue(undefined),
  showQuickPick: jest.fn().mockResolvedValue(undefined),
  createStatusBarItem: jest.fn(() => ({
    text: '',
    command: '',
    tooltip: '',
    show: jest.fn(),
    hide: jest.fn(),
    dispose: jest.fn(),
  })),
  createOutputChannel: jest.fn(() => ({
    name: 'mock-output',
    append: jest.fn(),
    appendLine: jest.fn(),
    show: jest.fn(),
    hide: jest.fn(),
    clear: jest.fn(),
    dispose: jest.fn(),
  })),
  createWebviewPanel: jest.fn(),
  createTreeView: jest.fn(),
  activeTextEditor: undefined,
  visibleTextEditors: [],
  onDidChangeActiveTextEditor: jest.fn(),
  onDidChangeTextEditorSelection: jest.fn(),
  onDidChangeTextEditorVisibleRanges: jest.fn(),
};

// Create a function that always returns the configuration
const getConfigurationFn = (section?: string) => {
  // 如果指定了 section（如 'aicoding'），返回一个配置对象
  // 该对象的 get 方法会查找相对键（不带 section 前缀）
  if (section) {
    return {
      get: (key: string, defaultValue?: any) => {
        // 查找相对键（如 'localService.url'）
        const relativeKey = key;
        // 也查找绝对键（如 'aicoding.localService.url'）
        const absoluteKey = `${section}.${key}`;
        return configMap[relativeKey] !== undefined 
          ? configMap[relativeKey] 
          : (configMap[absoluteKey] !== undefined ? configMap[absoluteKey] : defaultValue);
      },
      update: jest.fn(),
      has: jest.fn(),
      inspect: jest.fn(),
    };
  }
  return mockConfiguration;
};

export const workspace = {
  workspaceFolders: [mockWorkspaceFolder],
  getConfiguration: getConfigurationFn,
  onDidChangeConfiguration: jest.fn(() => ({
    dispose: jest.fn(),
  })),
  onDidChangeWorkspaceFolders: jest.fn(() => ({
    dispose: jest.fn(),
  })),
  openTextDocument: jest.fn().mockResolvedValue({
    uri: { fsPath: '/mock/file.ts' },
    fileName: 'file.ts',
    languageId: 'typescript',
    getText: jest.fn(() => 'mock content'),
    lineCount: 10,
    lineAt: jest.fn(),
  }),
  saveAll: jest.fn().mockResolvedValue(true),
  findFiles: jest.fn().mockResolvedValue([]),
  getWorkspaceFolder: jest.fn(() => mockWorkspaceFolder),
  asRelativePath: jest.fn((path: string) => path),
  fs: {
    readFile: jest.fn(),
    writeFile: jest.fn(),
    stat: jest.fn(),
    readDirectory: jest.fn(),
  },
};

export const commands = {
  executeCommand: jest.fn().mockResolvedValue(undefined),
  registerCommand: jest.fn(() => ({
    dispose: jest.fn(),
  })),
  registerTextEditorCommand: jest.fn(() => ({
    dispose: jest.fn(),
  })),
};

export const Uri = {
  file: jest.fn((path: string) => ({
    fsPath: path,
    path,
    scheme: 'file',
    authority: '',
    query: '',
    fragment: '',
    toString: jest.fn(() => `file://${path}`),
    toJSON: jest.fn(),
  })),
  parse: jest.fn((uri: string) => ({
    fsPath: uri.replace('file://', ''),
    path: uri.replace('file://', ''),
    scheme: 'file',
    authority: '',
    query: '',
    fragment: '',
    toString: jest.fn(() => uri),
    toJSON: jest.fn(),
  })),
};

export const ViewColumn = {
  One: 1,
  Two: 2,
  Three: 3,
  Four: 4,
  Five: 5,
  Six: 6,
  Seven: 7,
  Eight: 8,
  Nine: 9,
  Active: -1,
  Beside: -2,
};

export const StatusBarAlignment = {
  Left: 1,
  Right: 2,
};

export const ConfigurationTarget = {
  Global: 1,
  Workspace: 2,
  WorkspaceFolder: 3,
};

export const TreeItemCollapsibleState = {
  None: 0,
  Collapsed: 1,
  Expanded: 2,
};

export default {
  window,
  workspace,
  commands,
  Uri,
  ViewColumn,
  StatusBarAlignment,
  ConfigurationTarget,
  TreeItemCollapsibleState,
};

