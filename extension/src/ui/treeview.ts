/**
 * TreeView 数据提供者（最小可用版本）
 */

import * as vscode from 'vscode';

export class TaskTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly taskId?: string
  ) {
    super(label, collapsibleState);
  }
}

export class TaskTreeProvider implements vscode.TreeDataProvider<TaskTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<TaskTreeItem | undefined | null | void> = new vscode.EventEmitter<TaskTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<TaskTreeItem | undefined | null | void> = this._onDidChangeTreeData.event;
  
  private tasks: TaskTreeItem[] = [];
  
  refresh(): void {
    this._onDidChangeTreeData.fire();
  }
  
  getTreeItem(element: TaskTreeItem): vscode.TreeItem {
    return element;
  }
  
  getChildren(element?: TaskTreeItem): Thenable<TaskTreeItem[]> {
    if (!element) {
      return Promise.resolve(this.tasks);
    }
    return Promise.resolve([]);
  }
  
  addTask(label: string, taskId: string): void {
    const task = new TaskTreeItem(
      label,
      vscode.TreeItemCollapsibleState.None,
      taskId
    );
    this.tasks.push(task);
    this.refresh();
  }
}

