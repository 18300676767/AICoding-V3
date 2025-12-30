/**
 * 依赖注入容器
 * 
 * 管理服务的注册和解析，支持单例和工厂模式
 */

import { ModuleContext, ServiceFactory } from './types';

/**
 * 依赖注入容器类
 */
export class DependencyInjector {
  private services: Map<string, any> = new Map();
  private factories: Map<string, ServiceFactory<any>> = new Map();
  private singletons: Map<string, any> = new Map();
  private context: ModuleContext | null = null;

  /**
   * 设置模块上下文
   * @param context 模块上下文
   */
  setContext(context: ModuleContext): void {
    this.context = context;
  }

  /**
   * 注册服务实例
   * @param name 服务名称
   * @param instance 服务实例
   */
  register<T>(name: string, instance: T): void {
    this.services.set(name, instance);
  }

  /**
   * 注册服务工厂（每次调用都创建新实例）
   * @param name 服务名称
   * @param factory 服务工厂函数
   */
  registerFactory<T>(name: string, factory: ServiceFactory<T>): void {
    if (!this.context) {
      throw new Error('ModuleContext must be set before registering factories');
    }
    this.factories.set(name, factory);
  }

  /**
   * 注册单例服务（工厂函数，但只创建一次）
   * @param name 服务名称
   * @param factory 服务工厂函数
   */
  registerSingleton<T>(name: string, factory: ServiceFactory<T>): void {
    if (!this.context) {
      throw new Error('ModuleContext must be set before registering singletons');
    }
    this.factories.set(name, factory);
    // 标记为单例
    this.singletons.set(name, null);
  }

  /**
   * 获取服务
   * @param name 服务名称
   * @returns 服务实例
   */
  get<T>(name: string): T {
    // 先检查已注册的实例
    if (this.services.has(name)) {
      return this.services.get(name) as T;
    }

    // 检查单例
    if (this.singletons.has(name)) {
      const singleton = this.singletons.get(name);
      if (singleton !== null) {
        return singleton as T;
      }
      // 单例未创建，使用工厂创建
      const factory = this.factories.get(name);
      if (factory && this.context) {
        const instance = factory(this.context);
        this.singletons.set(name, instance);
        return instance as T;
      }
    }

    // 检查工厂
    const factory = this.factories.get(name);
    if (factory && this.context) {
      return factory(this.context) as T;
    }

    throw new Error(`Service "${name}" not found`);
  }

  /**
   * 检查服务是否存在
   * @param name 服务名称
   * @returns 是否存在
   */
  has(name: string): boolean {
    return (
      this.services.has(name) ||
      this.factories.has(name) ||
      (this.singletons.has(name) && this.singletons.get(name) !== null)
    );
  }

  /**
   * 移除服务
   * @param name 服务名称
   */
  remove(name: string): void {
    this.services.delete(name);
    this.factories.delete(name);
    this.singletons.delete(name);
  }

  /**
   * 清除所有服务
   */
  clear(): void {
    this.services.clear();
    this.factories.clear();
    this.singletons.clear();
  }

  /**
   * 获取所有已注册的服务名称
   * @returns 服务名称数组
   */
  getServiceNames(): string[] {
    const names = new Set<string>();
    this.services.forEach((_, name) => names.add(name));
    this.factories.forEach((_, name) => names.add(name));
    this.singletons.forEach((_, name) => names.add(name));
    return Array.from(names);
  }
}

