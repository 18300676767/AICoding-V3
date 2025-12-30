/**
 * 核心类型定义
 * 
 * 定义集成管理器的核心接口和类型
 */

import * as vscode from 'vscode';
import { EventBus } from './event-bus';
import { DependencyInjector } from './dependency-injector';
import { ModuleRegistry } from './module-registry';

/**
 * 模块接口
 * 所有功能模块必须实现此接口
 */
export interface IModule {
  /** 模块名称（唯一标识） */
  name: string;
  
  /** 模块版本 */
  version?: string;
  
  /** 依赖的其他模块名称 */
  dependencies?: string[];
  
  /** 初始化方法 */
  init?(context: ModuleContext): Promise<void> | void;
  
  /** 销毁方法 */
  destroy?(): Promise<void> | void;
}

/**
 * 模块上下文
 * 提供给模块的运行时环境
 */
export interface ModuleContext {
  /** 事件总线 */
  eventBus: EventBus;
  
  /** 依赖注入容器 */
  injector: DependencyInjector;
  
  /** 模块注册表 */
  registry: ModuleRegistry;
  
  /** VS Code API */
  vscode: typeof vscode;
  
  /** 扩展上下文 */
  extensionContext?: vscode.ExtensionContext;
}

/**
 * 事件处理器类型
 */
export type EventHandler = (...args: any[]) => void | Promise<void>;

/**
 * 服务工厂函数类型
 */
export type ServiceFactory<T> = (context: ModuleContext) => T;

/**
 * 模块初始化选项
 */
export interface ModuleInitOptions {
  /** 是否跳过依赖检查 */
  skipDependencyCheck?: boolean;
  
  /** 初始化超时时间（毫秒） */
  timeout?: number;
}

