const languageMap = [
  { pattern: /\.(ts|tsx)$/, label: 'TypeScript' },
  { pattern: /\.(js|jsx)$/, label: 'JavaScript' },
  { pattern: /\.(py)$/, label: 'Python' },
  { pattern: /\.(java)$/, label: 'Java' },
  { pattern: /\.(go)$/, label: 'Go' },
  { pattern: /\.(cs)$/, label: 'C#' },
  { pattern: /\.(cpp|cxx|cc|h|hpp)$/, label: 'C/C++' },
  { pattern: /\.(rb)$/, label: 'Ruby' },
  { pattern: /\.(php)$/, label: 'PHP' },
  { pattern: /\.(json)$/, label: 'JSON' },
  { pattern: /\.(yml|yaml)$/, label: 'YAML' },
  { pattern: /\.(md)$/, label: 'Markdown' },
  { pattern: /\.(css)$/, label: 'CSS' },
  { pattern: /\.(scss|sass)$/, label: 'SCSS' },
  { pattern: /\.(less)$/, label: 'Less' },
  { pattern: /\.(html|htm)$/, label: 'HTML' },
  { pattern: /\.(xml)$/, label: 'XML' }
];

export function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

/**
 * 将绝对路径转换为相对路径（如果可能），统一使用 `/`
 */
export function normalizeFilePath(filePath, workspaceRoot) {
  if (!filePath) {
    return '';
  }

  let normalized = filePath.trim();

  if (normalized.match(/^[A-Z]:[\\/]/i) || normalized.startsWith('/')) {
    if (workspaceRoot) {
      const workspaceRootNormalized = workspaceRoot.replace(/\\/g, '/');
      const filePathNormalized = normalized.replace(/\\/g, '/');

      if (filePathNormalized.toLowerCase().startsWith(workspaceRootNormalized.toLowerCase())) {
        const relativePath = filePathNormalized.slice(workspaceRootNormalized.length);
        normalized = relativePath.replace(/^\/+/, '');
      } else {
        normalized = normalized.split(/[/\\]/).pop() || normalized;
      }
    } else {
      normalized = normalized.split(/[/\\]/).pop() || normalized;
    }
  }

  normalized = normalized.replace(/\\/g, '/');
  return normalized;
}

export function getLanguageLabel(filePath) {
  if (!filePath) {
    return 'Plain Text';
  }
  for (const { pattern, label } of languageMap) {
    if (pattern.test(filePath)) {
      return label;
    }
  }
  return 'Plain Text';
}


