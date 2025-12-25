export function createVscodeService() {
  const vscode = acquireVsCodeApi();
  const subscribers = new Set();

  window.addEventListener('message', (event) => {
    const message = event.data;
    subscribers.forEach((handler) => handler(message));
  });

  return {
    postMessage(message) {
      vscode.postMessage(message);
    },
    onMessage(handler) {
      subscribers.add(handler);
      return () => subscribers.delete(handler);
    },
    setState(state) {
      vscode.setState(state);
    },
    getState() {
      return vscode.getState();
    }
  };
}

