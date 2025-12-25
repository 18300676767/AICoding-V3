/**
 * 配置管理 TreeView
 */

import * as vscode from 'vscode';
import { localService } from '../communication/local-service';

/**
 * 配置项 TreeItem
 */
export class ConfigTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly configKey?: string,
    public readonly configValue?: any,
    public readonly description?: string
  ) {
    super(label, collapsibleState);
    this.tooltip = description || `${label}: ${configValue}`;
    this.description = configValue !== undefined ? String(configValue) : description;
    
    // 添加命令支持
    if (configKey && collapsibleState === vscode.TreeItemCollapsibleState.None) {
      this.command = {
        command: 'aicoding.editConfig',
        title: '编辑配置',
        arguments: [configKey, configValue]
      };
    }
  }

  contextValue = 'configItem';
}

/**
 * 配置管理 TreeView Provider
 */
export class ConfigTreeProvider implements vscode.TreeDataProvider<ConfigTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<ConfigTreeItem | undefined | null | void> = 
    new vscode.EventEmitter<ConfigTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<ConfigTreeItem | undefined | null | void> = 
    this._onDidChangeTreeData.event;

  private config: any = null;

  /**
   * 刷新配置
   */
  async refresh(): Promise<void> {
    try {
      const response = await localService.getConfig();
      this.config = response.config;
      this._onDidChangeTreeData.fire();
    } catch (error) {
      vscode.window.showErrorMessage(`获取配置失败: ${error}`);
    }
  }

  /**
   * 获取 TreeItem
   */
  getTreeItem(element: ConfigTreeItem): vscode.TreeItem {
    return element;
  }

  /**
   * 获取子节点
   */
  getChildren(element?: ConfigTreeItem): Thenable<ConfigTreeItem[]> {
    if (!this.config) {
      this.refresh();
      return Promise.resolve([new ConfigTreeItem('加载中...', vscode.TreeItemCollapsibleState.None)]);
    }

    if (!element) {
      // 根节点：显示配置分类
      return Promise.resolve([
        new ConfigTreeItem('Ollama', vscode.TreeItemCollapsibleState.Collapsed, 'ollama'),
        new ConfigTreeItem('ChromaDB', vscode.TreeItemCollapsibleState.Collapsed, 'chromadb'),
        new ConfigTreeItem('向量嵌入', vscode.TreeItemCollapsibleState.Collapsed, 'embedding'),
        new ConfigTreeItem('向量索引', vscode.TreeItemCollapsibleState.Collapsed, 'vector')
      ]);
    }

    // 子节点：显示具体配置项
    const category = element.configKey;
    if (category && this.config[category]) {
      const items: ConfigTreeItem[] = [];
      const categoryConfig = this.config[category];

      for (const [key, value] of Object.entries(categoryConfig)) {
        const fullKey = `${category}.${key}`;
        const displayValue = this.formatConfigValue(value);
        items.push(new ConfigTreeItem(
          key,
          vscode.TreeItemCollapsibleState.None,
          fullKey,
          value,
          `${key}: ${displayValue}`
        ));
      }
      return Promise.resolve(items);
    }

    return Promise.resolve([]);
  }

  /**
   * 格式化配置值显示
   */
  private formatConfigValue(value: any): string {
    if (typeof value === 'boolean') {
      return value ? '启用' : '禁用';
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  }

  /**
   * 更新配置项
   */
  async updateConfig(key: string, value: any): Promise<void> {
    try {
      // 构建嵌套配置对象
      const keys = key.split('.');
      const updates: any = {};
      let current = updates;
      for (let i = 0; i < keys.length - 1; i++) {
        current[keys[i]] = {};
        current = current[keys[i]];
      }
      current[keys[keys.length - 1]] = value;

      await localService.updateConfig(updates);
      await this.refresh();
      vscode.window.showInformationMessage(`配置已更新: ${key} = ${value}`);
    } catch (error: any) {
      vscode.window.showErrorMessage(`更新配置失败: ${error.message}`);
    }
  }
}
