# 集成管理器实现示例

本文档展示集成管理器的核心实现代码，帮助理解如何通过小模块组合实现复杂功能。

## 核心接口定义

### 1. 模块接口

```typescript
// core/types.ts
export interface IModule {
  /** 模块名称（唯一标识） */
  name: string;
  
  /** 模块版本 */
  version: string;
  
  /** 依赖的其他模块名称 */
  dependencies?: string[];
  
  /** 初始化方法 */
  init?(context: ModuleContext): Promise<void>;
  
  /** 销毁方法 */
  destroy?(): Promise<void>;
}

export interface ModuleContext {
  /** 事件总线 */
  eventBus: EventBus;
  
  /** 依赖注入容器 */
  injector: DependencyInjector;
  
  /** 模块注册表 */
  registry: ModuleRegistry;
  
  /** VS Code API */
  vscode: typeof import('vscode');
  
  /** 扩展上下文 */
  extensionContext?: vscode.ExtensionContext;
}
```

### 2. 事件总线

```typescript
// core/event-bus.ts
export type EventHandler = (...args: any[]) => void | Promise<void>;

export class EventBus {
  private handlers: Map<string, Set<EventHandler>> = new Map();

  /**
   * 订阅事件
   */
  on(event: string, handler: EventHandler): void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler);
  }

  /**
   * 取消订阅
   */
  off(event: string, handler: EventHandler): void {
    const handlers = this.handlers.get(event);
    if (handlers) {
      handlers.delete(handler);
    }
  }

  /**
   * 触发事件（同步）
   */
  emit(event: string, ...args: any[]): boolean {
    const handlers = this.handlers.get(event);
    if (!handlers || handlers.size === 0) {
      return false;
    }
    
    handlers.forEach(handler => {
      try {
        handler(...args);
      } catch (error) {
        console.error(`[EventBus] Error in handler for ${event}:`, error);
      }
    });
    
    return true;
  }

  /**
   * 触发事件（异步）
   */
  async emitAsync(event: string, ...args: any[]): Promise<boolean> {
    const handlers = this.handlers.get(event);
    if (!handlers || handlers.size === 0) {
      return false;
    }
    
    await Promise.all(
      Array.from(handlers).map(async handler => {
        try {
          await handler(...args);
        } catch (error) {
          console.error(`[EventBus] Error in handler for ${event}:`, error);
        }
      })
    );
    
    return true;
  }

  /**
   * 清除所有事件监听
   */
  clear(): void {
    this.handlers.clear();
  }
}
```

### 3. 依赖注入容器

```typescript
// core/dependency-injector.ts
export class DependencyInjector {
  private services: Map<string, any> = new Map();
  private factories: Map<string, () => any> = new Map();

  /**
   * 注册服务实例
   */
  register<T>(name: string, instance: T): void {
    this.services.set(name, instance);
  }

  /**
   * 注册服务工厂
   */
  registerFactory<T>(name: string, factory: () => T): void {
    this.factories.set(name, factory);
  }

  /**
   * 获取服务
   */
  get<T>(name: string): T {
    // 优先返回已注册的实例
    if (this.services.has(name)) {
      return this.services.get(name) as T;
    }
    
    // 使用工厂创建实例
    if (this.factories.has(name)) {
      const instance = this.factories.get(name)!();
      this.services.set(name, instance); // 缓存实例
      return instance as T;
    }
    
    throw new Error(`Service "${name}" not found`);
  }

  /**
   * 检查服务是否存在
   */
  has(name: string): boolean {
    return this.services.has(name) || this.factories.has(name);
  }

  /**
   * 清除所有服务
   */
  clear(): void {
    this.services.clear();
    this.factories.clear();
  }
}
```

### 4. 模块注册表

```typescript
// core/module-registry.ts
import { IModule } from './types';

export class ModuleRegistry {
  private modules: Map<string, IModule> = new Map();
  private initialized: Set<string> = new Set();

  /**
   * 注册模块
   */
  register(module: IModule): void {
    if (this.modules.has(module.name)) {
      throw new Error(`Module "${module.name}" already registered`);
    }
    this.modules.set(module.name, module);
  }

  /**
   * 获取模块
   */
  get<T extends IModule>(name: string): T | undefined {
    return this.modules.get(name) as T | undefined;
  }

  /**
   * 获取所有模块
   */
  getAll(): IModule[] {
    return Array.from(this.modules.values());
  }

  /**
   * 检查模块是否已初始化
   */
  isInitialized(name: string): boolean {
    return this.initialized.has(name);
  }

  /**
   * 标记模块为已初始化
   */
  markInitialized(name: string): void {
    this.initialized.add(name);
  }

  /**
   * 拓扑排序（按依赖顺序）
   */
  topologicalSort(): IModule[] {
    const sorted: IModule[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const visit = (module: IModule) => {
      if (visiting.has(module.name)) {
        throw new Error(`Circular dependency detected: ${module.name}`);
      }
      if (visited.has(module.name)) {
        return;
      }

      visiting.add(module.name);

      // 先访问依赖
      if (module.dependencies) {
        for (const depName of module.dependencies) {
          const dep = this.get(depName);
          if (!dep) {
            throw new Error(`Dependency "${depName}" not found for module "${module.name}"`);
          }
          visit(dep);
        }
      }

      visiting.delete(module.name);
      visited.add(module.name);
      sorted.push(module);
    };

    for (const module of this.modules.values()) {
      visit(module);
    }

    return sorted;
  }
}
```

### 5. 集成管理器

```typescript
// core/integration-manager.ts
import { IModule, ModuleContext } from './types';
import { EventBus } from './event-bus';
import { DependencyInjector } from './dependency-injector';
import { ModuleRegistry } from './module-registry';
import * as vscode from 'vscode';

export class IntegrationManager {
  private registry: ModuleRegistry;
  private eventBus: EventBus;
  private injector: DependencyInjector;
  private context: ModuleContext;
  private initialized = false;

  constructor(extensionContext?: vscode.ExtensionContext) {
    this.registry = new ModuleRegistry();
    this.eventBus = new EventBus();
    this.injector = new DependencyInjector();
    
    this.context = {
      eventBus: this.eventBus,
      injector: this.injector,
      registry: this.registry,
      vscode,
      extensionContext,
    };
  }

  /**
   * 注册模块
   */
  register(module: IModule): void {
    this.registry.register(module);
  }

  /**
   * 批量注册模块
   */
  registerAll(modules: IModule[]): void {
    modules.forEach(module => this.register(module));
  }

  /**
   * 初始化所有模块
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      throw new Error('IntegrationManager already initialized');
    }

    // 按依赖顺序排序
    const sortedModules = this.registry.topologicalSort();

    // 初始化每个模块
    for (const module of sortedModules) {
      if (module.init) {
        try {
          await module.init(this.context);
          this.registry.markInitialized(module.name);
          console.log(`[IntegrationManager] Module "${module.name}" initialized`);
        } catch (error) {
          console.error(`[IntegrationManager] Failed to initialize module "${module.name}":`, error);
          throw error;
        }
      }
    }

    this.initialized = true;
    console.log(`[IntegrationManager] All modules initialized (${sortedModules.length} modules)`);
  }

  /**
   * 获取模块
   */
  getModule<T extends IModule>(name: string): T | undefined {
    return this.registry.get<T>(name);
  }

  /**
   * 获取事件总线
   */
  getEventBus(): EventBus {
    return this.eventBus;
  }

  /**
   * 获取依赖注入容器
   */
  getInjector(): DependencyInjector {
    return this.injector;
  }

  /**
   * 销毁所有模块
   */
  async destroy(): Promise<void> {
    const modules = this.registry.getAll().reverse(); // 逆序销毁

    for (const module of modules) {
      if (module.destroy) {
        try {
          await module.destroy();
          console.log(`[IntegrationManager] Module "${module.name}" destroyed`);
        } catch (error) {
          console.error(`[IntegrationManager] Failed to destroy module "${module.name}":`, error);
        }
      }
    }

    this.eventBus.clear();
    this.injector.clear();
    this.initialized = false;
  }
}
```

## 模块实现示例

### 1. 聊天处理器模块

```typescript
// ui/handlers/chat-handler.ts
import { IModule, ModuleContext } from '../../core/types';
import { EventBus } from '../../core/event-bus';

export class ChatHandler implements IModule {
  name = 'chat-handler';
  version = '1.0.0';
  dependencies = ['history-service', 'workspace-service'];

  private eventBus!: EventBus;
  private historyService: any;
  private workspaceService: any;

  async init(context: ModuleContext): Promise<void> {
    this.eventBus = context.eventBus;
    this.historyService = context.injector.get('history-service');
    this.workspaceService = context.injector.get('workspace-service');

    // 注册消息处理器
    this.eventBus.on('message:chat-input', this.handleChatInput.bind(this));
    this.eventBus.on('message:cancel-chat', this.handleCancelChat.bind(this));
  }

  private async handleChatInput(message: any): Promise<void> {
    const { input, chatSectionId } = message;
    
    // 创建用户历史项
    const userItem = this.historyService.createUserItem(chatSectionId, input);
    this.historyService.addItem(userItem);

    // 创建系统历史项
    const systemItem = this.historyService.createSystemItem(chatSectionId);
    this.historyService.addItem(systemItem);

    // 获取工作区上下文
    const workspaceContext = await this.workspaceService.getContext();

    // 触发聊天请求事件
    await this.eventBus.emitAsync('chat:request', {
      input,
      chatSectionId,
      context: workspaceContext,
    });
  }

  private async handleCancelChat(): Promise<void> {
    await this.eventBus.emitAsync('chat:cancelled');
  }

  async destroy(): Promise<void> {
    this.eventBus.off('message:chat-input', this.handleChatInput);
    this.eventBus.off('message:cancel-chat', this.handleCancelChat);
  }
}
```

### 2. 历史记录服务模块

```typescript
// ui/services/history-service.ts
import { IModule, ModuleContext } from '../../core/types';

export interface HistoryItem {
  id: string;
  entity: 'USER' | 'ASSISTANT' | 'SYSTEM';
  markdownText: string;
  chatSectionId: string;
  timestamp: string;
}

export class HistoryService implements IModule {
  name = 'history-service';
  version = '1.0.0';

  private history: HistoryItem[] = [];
  private nextChatSectionCounter = 1;

  async init(context: ModuleContext): Promise<void> {
    // 注册到依赖注入容器
    context.injector.register(this.name, this);
  }

  createUserItem(chatSectionId: string, text: string): HistoryItem {
    return {
      id: `user-${chatSectionId}-${Date.now()}`,
      entity: 'USER',
      markdownText: text,
      chatSectionId,
      timestamp: new Date().toISOString(),
    };
  }

  createSystemItem(chatSectionId: string): HistoryItem {
    return {
      id: `system-${chatSectionId}-${Date.now()}`,
      entity: 'SYSTEM',
      markdownText: '',
      chatSectionId,
      timestamp: new Date().toISOString(),
    };
  }

  addItem(item: HistoryItem): void {
    this.history.push(item);
  }

  getHistory(chatSectionId?: string): HistoryItem[] {
    if (chatSectionId) {
      return this.history.filter(item => item.chatSectionId === chatSectionId);
    }
    return [...this.history];
  }

  generateChatSectionId(): string {
    return `local-${this.nextChatSectionCounter++}`;
  }

  async destroy(): Promise<void> {
    this.history = [];
  }
}
```

### 3. 工作区服务模块

```typescript
// ui/services/workspace-service.ts
import { IModule, ModuleContext } from '../../core/types';
import * as vscode from 'vscode';

export class WorkspaceService implements IModule {
  name = 'workspace-service';
  version = '1.0.0';

  private vscode!: typeof vscode;

  async init(context: ModuleContext): Promise<void> {
    this.vscode = context.vscode;
    context.injector.register(this.name, this);
  }

  async getContext(): Promise<any> {
    const workspaceRoot = this.vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const openFiles = await this.getOpenFilesInfo(workspaceRoot);
    
    return {
      workspaceRoot,
      openFiles,
    };
  }

  private async getOpenFilesInfo(workspaceRoot?: string): Promise<any[]> {
    const openFiles: any[] = [];
    
    for (const editor of this.vscode.window.visibleTextEditors) {
      const document = editor.document;
      if (document.uri.scheme === 'file') {
        const relativePath = workspaceRoot
          ? this.vscode.workspace.asRelativePath(document.uri, false)
          : document.uri.fsPath;
        
        openFiles.push({
          path: relativePath,
          uri: document.uri.toString(),
          language: document.languageId,
          lineCount: document.lineCount,
        });
      }
    }
    
    return openFiles;
  }

  async destroy(): Promise<void> {
    // 清理资源
  }
}
```

## 使用示例

### 在侧边栏管理器中使用

```typescript
// ui/managers/sidebar-manager.ts
import { IntegrationManager } from '../../core/integration-manager';
import { ChatHandler } from '../handlers/chat-handler';
import { FileHandler } from '../handlers/file-handler';
import { DiffHandler } from '../handlers/diff-handler';
import { HistoryService } from '../services/history-service';
import { WorkspaceService } from '../services/workspace-service';
import { WebviewBase } from './webview-base';

export class SidebarManager extends WebviewBase {
  private integrationManager: IntegrationManager;

  constructor(extensionUri: vscode.Uri, view: vscode.WebviewView, context: vscode.ExtensionContext) {
    super(extensionUri);
    
    // 创建集成管理器
    this.integrationManager = new IntegrationManager(context);
    
    // 注册所有模块
    this.integrationManager.registerAll([
      new HistoryService(),
      new WorkspaceService(),
      new ChatHandler(),
      new FileHandler(),
      new DiffHandler(),
    ]);
    
    // 初始化所有模块
    this.integrationManager.initialize().catch(console.error);
    
    // 监听 webview 消息
    view.webview.onDidReceiveMessage(
      async (message) => {
        // 通过事件总线分发消息
        await this.integrationManager.getEventBus().emitAsync('message:received', message);
      },
      null,
      context.subscriptions
    );
  }

  async handleMessage(message: unknown): Promise<boolean> {
    // 通过事件总线分发消息
    return await this.integrationManager.getEventBus().emitAsync('message:received', message);
  }

  async destroy(): Promise<void> {
    await this.integrationManager.destroy();
  }
}
```

## 优势总结

1. **模块化**：每个模块 < 300 行，职责单一
2. **可组合**：通过集成管理器组合模块
3. **易扩展**：新增功能只需添加新模块
4. **易测试**：每个模块可独立测试
5. **依赖管理**：自动处理模块依赖关系
6. **生命周期**：统一的初始化和销毁流程

