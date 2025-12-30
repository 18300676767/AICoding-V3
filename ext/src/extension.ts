/**
 * VS Code 插件入口（重构版）
 * 
 * 使用集成管理器初始化所有模块
 */

import * as vscode from 'vscode';
import { IntegrationManager } from './core/integration-manager';
import { getAllModules } from './modules';

let integrationManager: IntegrationManager;

/**
 * 插件激活函数
 */
export function activate(context: vscode.ExtensionContext) {
  console.log('[Extension] AI Coding 插件已激活（重构版）');

  // 创建集成管理器
  integrationManager = new IntegrationManager(context);

  // 注册所有模块
  const modules = getAllModules(integrationManager.getContext());
  integrationManager.registerAll(modules);

  // 初始化所有模块
  integrationManager.initializeAll().catch(error => {
    console.error('[Extension] Failed to initialize modules:', error);
    vscode.window.showErrorMessage(`AI Coding 插件初始化失败: ${error.message}`);
  });

  // 注册清理函数
  context.subscriptions.push({
    dispose: async () => {
      console.log('[Extension] AI Coding 插件正在关闭...');
      await integrationManager.destroyAll();
      console.log('[Extension] AI Coding 插件已关闭');
    },
  });
}

/**
 * 插件停用函数
 */
export function deactivate() {
  console.log('[Extension] AI Coding 插件已停用');
}

