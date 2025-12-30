/**
 * 模块注册表
 * 
 * 管理所有已注册的模块，支持模块发现和依赖解析
 */

import { IModule } from './types';

/**
 * 模块注册表类
 */
export class ModuleRegistry {
  private modules: Map<string, IModule> = new Map();
  private moduleMetadata: Map<string, ModuleMetadata> = new Map();

  /**
   * 注册模块
   * @param module 模块实例
   */
  register(module: IModule): void {
    if (this.modules.has(module.name)) {
      console.warn(`[ModuleRegistry] Module "${module.name}" is already registered, overwriting...`);
    }

    this.modules.set(module.name, module);
    this.moduleMetadata.set(module.name, {
      name: module.name,
      version: module.version || '1.0.0',
      dependencies: module.dependencies || [],
      registeredAt: Date.now(),
    });
  }

  /**
   * 获取模块
   * @param name 模块名称
   * @returns 模块实例
   */
  get(name: string): IModule | undefined {
    return this.modules.get(name);
  }

  /**
   * 检查模块是否存在
   * @param name 模块名称
   * @returns 是否存在
   */
  has(name: string): boolean {
    return this.modules.has(name);
  }

  /**
   * 获取所有模块
   * @returns 模块数组
   */
  getAll(): IModule[] {
    return Array.from(this.modules.values());
  }

  /**
   * 获取所有模块名称
   * @returns 模块名称数组
   */
  getModuleNames(): string[] {
    return Array.from(this.modules.keys());
  }

  /**
   * 获取模块的依赖
   * @param name 模块名称
   * @returns 依赖模块名称数组
   */
  getDependencies(name: string): string[] {
    const metadata = this.moduleMetadata.get(name);
    return metadata?.dependencies || [];
  }

  /**
   * 检查模块的所有依赖是否都已注册
   * @param name 模块名称
   * @returns 是否所有依赖都已注册
   */
  hasAllDependencies(name: string): boolean {
    const dependencies = this.getDependencies(name);
    return dependencies.every(dep => this.has(dep));
  }

  /**
   * 获取缺失的依赖
   * @param name 模块名称
   * @returns 缺失的依赖模块名称数组
   */
  getMissingDependencies(name: string): string[] {
    const dependencies = this.getDependencies(name);
    return dependencies.filter(dep => !this.has(dep));
  }

  /**
   * 移除模块
   * @param name 模块名称
   */
  unregister(name: string): void {
    this.modules.delete(name);
    this.moduleMetadata.delete(name);
  }

  /**
   * 清除所有模块
   */
  clear(): void {
    this.modules.clear();
    this.moduleMetadata.clear();
  }

  /**
   * 获取模块元数据
   * @param name 模块名称
   * @returns 模块元数据
   */
  getMetadata(name: string): ModuleMetadata | undefined {
    return this.moduleMetadata.get(name);
  }
}

/**
 * 模块元数据
 */
interface ModuleMetadata {
  name: string;
  version: string;
  dependencies: string[];
  registeredAt: number;
}

