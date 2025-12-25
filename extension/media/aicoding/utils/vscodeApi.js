// VS Code API 单例模块
// 确保 acquireVsCodeApi() 只被调用一次

let vscodeInstance = null;

export function getVscodeApi() {
  if (vscodeInstance === null) {
    vscodeInstance = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;
  }
  return vscodeInstance;
}

