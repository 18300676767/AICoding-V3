/**
 * 集成管理器
 * 
 * 核心组件，负责模块的注册、初始化、生命周期管理
 */

import { IModule, ModuleContext, ModuleInitOptions } from './types';
import { EventBus } from './event-bus';
import { DependencyInjector } from './dependency-injector';
import { ModuleRegistry } from './module-registry';
import * as vscode from 'vscode';

/**
 * 集成管理器类
 * 
 */
export class IntegrationManager {
  private eventBus: EventBus;
  private injector: DependencyInjector;
  private registry: ModuleRegistry;
  private context: ModuleContext;
  private initializedModules: Set<string> = new Set();
  private initializationOrder: string[] = [];

  constructor(extensionContext?: vscode.ExtensionContext) {
    this.eventBus = new EventBus();
    this.injector = new DependencyInjector();
    this.registry = new ModuleRegistry();

    this.context = {
      eventBus: this.eventBus,
      injector: this.injector,
      registry: this.registry,
      vscode: vscode,
      extensionContext,
    };

    this.injector.setContext(this.context);
  }

  /**
   * 注册模块
   * @param module 模块实例
   */
  register(module: IModule): void {
    this.registry.register(module);
    console.log(`[IntegrationManager] Module "${module.name}" registered`);
  }

  /**
   * 批量注册模块
   * @param modules 模块数组
   */
  registerAll(modules: IModule[]): void {
    modules.forEach(module => this.register(module));
  }

  /**
   * 初始化所有模块
   * @param options 初始化选项
   */
  async initializeAll(options: ModuleInitOptions = {}): Promise<void> {
    const modules = this.registry.getAll();
    
    // 按依赖顺序排序
    const sortedModules = this.sortModulesByDependencies(modules, options.skipDependencyCheck);

    console.log(`[IntegrationManager] Initializing ${sortedModules.length} modules...`);

    for (const module of sortedModules) {
      await this.initializeModule(module, options);
    }

    console.log(`[IntegrationManager] All modules initialized`);
    this.eventBus.emit('integration:initialized', this.initializationOrder);
  }

  /**
   * 初始化单个模块
   * @param module 模块实例
   * @param options 初始化选项
   */
  async initializeModule(module: IModule, options: ModuleInitOptions = {}): Promise<void> {
    if (this.initializedModules.has(module.name)) {
      console.log(`[IntegrationManager] Module "${module.name}" already initialized, skipping...`);
      return;
    }

    // 检查依赖
    if (!options.skipDependencyCheck) {
      const missingDeps = this.registry.getMissingDependencies(module.name);
      if (missingDeps.length > 0) {
        throw new Error(
          `Module "${module.name}" has missing dependencies: ${missingDeps.join(', ')}`
        );
      }

      // 确保依赖已初始化
      const dependencies = this.registry.getDependencies(module.name);
      for (const depName of dependencies) {
        const depModule = this.registry.get(depName);
        if (depModule && !this.initializedModules.has(depName)) {
          await this.initializeModule(depModule, options);
        }
      }
    }

    // 初始化模块
    if (module.init) {
      const timeout = options.timeout || 30000; // 默认30秒超时
      
      try {
        await Promise.race([
          module.init(this.context),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`Module "${module.name}" initialization timeout`)), timeout)
          ),
        ]);
        
        this.initializedModules.add(module.name);
        this.initializationOrder.push(module.name);
        console.log(`[IntegrationManager] Module "${module.name}" initialized`);
        this.eventBus.emit('module:initialized', module.name);
      } catch (error) {
        console.error(`[IntegrationManager] Failed to initialize module "${module.name}":`, error);
        throw error;
      }
    } else {
      this.initializedModules.add(module.name);
      this.initializationOrder.push(module.name);
      console.log(`[IntegrationManager] Module "${module.name}" initialized (no init method)`);
    }
  }

  /**
   * 销毁所有模块
   */
  async destroyAll(): Promise<void> {
    const modules = this.registry.getAll();
    
    // 按相反顺序销毁
    const reversedOrder = [...this.initializationOrder].reverse();

    for (const moduleName of reversedOrder) {
      const module = this.registry.get(moduleName);
      if (module && module.destroy) {
        try {
          await module.destroy();
          this.initializedModules.delete(moduleName);
          console.log(`[IntegrationManager] Module "${moduleName}" destroyed`);
          this.eventBus.emit('module:destroyed', moduleName);
        } catch (error) {
          console.error(`[IntegrationManager] Failed to destroy module "${moduleName}":`, error);
        }
      }
    }

    this.initializationOrder = [];
    this.eventBus.emit('integration:destroyed');
  }

  /**
   * 按依赖关系排序模块
   * @param modules 模块数组
   * @param skipCheck 是否跳过依赖检查
   * @returns 排序后的模块数组
   */
  private sortModulesByDependencies(
    modules: IModule[],
    skipCheck: boolean = false
  ): IModule[] {
    const sorted: IModule[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const visit = (module: IModule) => {
      if (visited.has(module.name)) {
        return;
      }

      if (visiting.has(module.name)) {
        throw new Error(`Circular dependency detected involving module "${module.name}"`);
      }

      visiting.add(module.name);

      // 处理依赖
      if (module.dependencies && !skipCheck) {
        for (const depName of module.dependencies) {
          const depModule = modules.find(m => m.name === depName);
          if (depModule) {
            visit(depModule);
          } else if (!this.registry.has(depName)) {
            throw new Error(`Module "${module.name}" depends on "${depName}" which is not registered`);
          }
        }
      }

      visiting.delete(module.name);
      visited.add(module.name);
      sorted.push(module);
    };

    modules.forEach(module => visit(module));
    return sorted;
  }

  /**
   * 获取模块上下文
   * @returns 模块上下文
   */
  getContext(): ModuleContext {
    return this.context;
  }

  /**
   * 获取事件总线
   * @returns 事件总线
   */
  getEventBus(): EventBus {
    return this.eventBus;
  }

  /**
   * 获取依赖注入容器
   * @returns 依赖注入容器
   */
  getInjector(): DependencyInjector {
    return this.injector;
  }

  /**
   * 获取模块注册表
   * @returns 模块注册表
   */
  getRegistry(): ModuleRegistry {
    return this.registry;
  }

  /**
   * 获取初始化顺序
   * @returns 模块名称数组
   */
  getInitializationOrder(): string[] {
    return [...this.initializationOrder];
  }
}

