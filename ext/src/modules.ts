/**
 * 模块索引文件
 * 
 * 统一管理所有模块的导入和注册
 */

import { IModule } from './core/types';
import { EditorContextService } from './features/editor/services/editor-context-service';
import { QuickQuestionActionHandler } from './features/editor/actions/quick-question-action-handler';
import { SuggestionFocusHandler } from './features/suggestion/handlers/suggestion-focus-handler';
import { SuggestionTabActionHandler } from './features/suggestion/actions/suggestion-tab-action-handler';
import { CommunicationManager } from './communication/manager';
import { ChatManager } from './features/chat/chat-manager';
import { ChatInputHandler } from './features/chat/handlers/chat-input-handler';
import { ChatStreamService } from './features/chat/services/chat-stream-service';
import { ChatStateService } from './features/chat/services/chat-state-service';
import { FileManager } from './features/file/file-manager';
import { FileOperationService } from './features/file/services/file-operation-service';
import { FileOpenHandler } from './features/file/handlers/file-open-handler';
import { FileSaveHandler } from './features/file/handlers/file-save-handler';
import { SidebarManager } from './ui/managers/sidebar-manager';
import { PanelManager } from './ui/managers/panel-manager';
import { UIManager } from './ui/ui-manager';
import { DiffManager } from './features/diff/diff-manager';
import { DiffPreviewService } from './features/diff/services/diff-preview-service';
import { DiffApplyService } from './features/diff/services/diff-apply-service';
import { DiffPreviewHandler } from './features/diff/handlers/diff-preview-handler';
import { DiffApplyHandler } from './features/diff/handlers/diff-apply-handler';
import { DiffRollbackHandler } from './features/diff/handlers/diff-rollback-handler';
import { TodoManager } from './features/todo/todo-manager';
import { TodoStateService } from './features/todo/services/todo-state-service';
import { TodoListHandler } from './features/todo/handlers/todo-list-handler';
import { TodoUpdateHandler } from './features/todo/handlers/todo-update-handler';
import { WorkspaceManager } from './features/workspace/workspace-manager';
import { WorkspaceSnapshotService } from './features/workspace/services/workspace-snapshot-service';
import { WorkspaceEnvService } from './features/workspace/services/workspace-env-service';
import { SessionManager } from './features/session/session-manager';
import { SessionStateService } from './features/session/services/session-state-service';
import { SessionPersistenceService } from './features/session/services/session-persistence-service';
import { CommandManager } from './features/command/command-manager';
import { CommandValidator } from './features/command/services/command-validator';
import { CommandExecutor } from './features/command/services/command-executor';
import { ConfigManager } from './features/config/config-manager';
import { ConfigService } from './features/config/services/config-service';
import { ConfigValidator } from './features/config/services/config-validator';
import { ToolManager } from './features/tool/tool-manager';
import { ToolRegistry } from './features/tool/services/tool-registry';
import { ToolExecutor } from './features/tool/services/tool-executor';
import { UserManager } from './features/user/user-manager';
import { UserService } from './features/user/services/user-service';

/**
 * 获取所有模块
 * @param context 模块上下文（用于服务注册）
 * @returns 模块数组
 */
export function getAllModules(context: any): IModule[] {
  // 编辑器上下文服务（作为服务注册）
  const editorContextServiceModule: IModule = {
    name: 'editor-context-service',
    init(context) {
      const service = new EditorContextService(context);
      context.injector.register('editor-context-service', service);
    },
  };

  // 代码提示焦点处理器
  const suggestionFocusHandlerModule: IModule = {
    name: 'suggestion-focus-handler',
    dependencies: [],
    async init(context) {
      const handler = new SuggestionFocusHandler();
      await handler.init(context);
      context.injector.register('suggestion-focus-handler', handler);
    },
  };

  // 快速问答动作处理器
  const quickQuestionActionHandlerModule: IModule = {
    name: 'quick-question-action-handler',
    dependencies: ['editor-context-service'],
    async init(context) {
      const handler = new QuickQuestionActionHandler();
      await handler.init(context);
    },
  };

  // 代码提示 Tab 动作处理器
  const suggestionTabActionHandlerModule: IModule = {
    name: 'suggestion-tab-action-handler',
    dependencies: ['suggestion-focus-handler', 'editor-context-service'],
    async init(context) {
      const handler = new SuggestionTabActionHandler();
      await handler.init(context);
    },
  };

  // 通信管理器
  const communicationManagerModule: IModule = {
    name: 'communication-manager',
    dependencies: [],
    async init(context) {
      const manager = new CommunicationManager();
      await manager.init(context);
      context.injector.register('communication-manager', manager);
    },
  };

  // 聊天流式服务
  const chatStreamServiceModule: IModule = {
    name: 'chat-stream-service',
    dependencies: [],
    init(context) {
      const service = new ChatStreamService(context);
      context.injector.register('chat-stream-service', service);
    },
  };

  // 聊天状态服务
  const chatStateServiceModule: IModule = {
    name: 'chat-state-service',
    dependencies: [],
    init(context) {
      const service = new ChatStateService(context);
      context.injector.register('chat-state-service', service);
    },
  };

  // 聊天管理器
  const chatManagerModule: IModule = {
    name: 'chat-manager',
    dependencies: [],
    async init(context) {
      const manager = new ChatManager();
      await manager.init(context);
    },
  };

  // 聊天输入处理器
  const chatInputHandlerModule: IModule = {
    name: 'chat-input-handler',
    dependencies: ['communication-manager', 'chat-stream-service', 'chat-state-service'],
    async init(context) {
      const handler = new ChatInputHandler();
      await handler.init(context);
    },
  };

  // 文件操作服务
  const fileOperationServiceModule: IModule = {
    name: 'file-operation-service',
    dependencies: ['communication-manager'],
    init(context) {
      const service = new FileOperationService(context);
      context.injector.register('file-operation-service', service);
    },
  };

  // 文件管理器
  const fileManagerModule: IModule = {
    name: 'file-manager',
    dependencies: [],
    async init(context) {
      const manager = new FileManager();
      await manager.init(context);
    },
  };

  // 文件打开处理器
  const fileOpenHandlerModule: IModule = {
    name: 'file-open-handler',
    dependencies: ['file-operation-service'],
    async init(context) {
      const handler = new FileOpenHandler();
      await handler.init(context);
    },
  };

  // 文件保存处理器
  const fileSaveHandlerModule: IModule = {
    name: 'file-save-handler',
    dependencies: ['file-operation-service'],
    async init(context) {
      const handler = new FileSaveHandler();
      await handler.init(context);
    },
  };

  return [
    // 通信层（最先初始化）
    communicationManagerModule,
    
    // 编辑器服务
    editorContextServiceModule,
    suggestionFocusHandlerModule,
    quickQuestionActionHandlerModule,
    suggestionTabActionHandlerModule,
    
    // 聊天服务（依赖通信管理器）
    chatStreamServiceModule,
    chatStateServiceModule,
    chatManagerModule,
    chatInputHandlerModule,
    
    // 文件服务（依赖通信管理器）
    fileOperationServiceModule,
    fileManagerModule,
    fileOpenHandlerModule,
    fileSaveHandlerModule,
    
    // UI 层（依赖通信管理器）
    {
      name: 'sidebar-manager',
      dependencies: [],
      async init(context) {
        const manager = new SidebarManager();
        await manager.init(context);
        context.injector.register('sidebar-manager', manager);
      },
    },
    
    {
      name: 'panel-manager',
      dependencies: [],
      async init(context) {
        const manager = new PanelManager();
        await manager.init(context);
        context.injector.register('panel-manager', manager);
      },
    },
    
    {
      name: 'ui-manager',
      dependencies: ['sidebar-manager', 'panel-manager'],
      async init(context) {
        const manager = new UIManager();
        await manager.init(context);
        context.injector.register('ui-manager', manager);
      },
    },
    
    // Diff 模块
    {
      name: 'diff-preview-service',
      dependencies: ['communication-manager'],
      init(context) {
        const service = new DiffPreviewService(context);
        context.injector.register('diff-preview-service', service);
      },
    },
    
    {
      name: 'diff-apply-service',
      dependencies: ['communication-manager'],
      init(context) {
        const service = new DiffApplyService(context);
        context.injector.register('diff-apply-service', service);
      },
    },
    
    {
      name: 'diff-manager',
      dependencies: [],
      async init(context) {
        const manager = new DiffManager();
        await manager.init(context);
      },
    },
    
    {
      name: 'diff-preview-handler',
      dependencies: ['communication-manager', 'diff-preview-service'],
      async init(context) {
        const handler = new DiffPreviewHandler();
        await handler.init(context);
      },
    },
    
    {
      name: 'diff-apply-handler',
      dependencies: ['communication-manager', 'diff-apply-service'],
      async init(context) {
        const handler = new DiffApplyHandler();
        await handler.init(context);
      },
    },
    
    {
      name: 'diff-rollback-handler',
      dependencies: ['communication-manager'],
      async init(context) {
        const handler = new DiffRollbackHandler();
        await handler.init(context);
      },
    },
    
    // Todo 模块
    {
      name: 'todo-state-service',
      dependencies: [],
      init(context) {
        const service = new TodoStateService(context);
        context.injector.register('todo-state-service', service);
      },
    },
    
    {
      name: 'todo-manager',
      dependencies: [],
      async init(context) {
        const manager = new TodoManager();
        await manager.init(context);
      },
    },
    
    {
      name: 'todo-list-handler',
      dependencies: ['todo-state-service'],
      async init(context) {
        const handler = new TodoListHandler();
        await handler.init(context);
      },
    },
    
    {
      name: 'todo-update-handler',
      dependencies: ['todo-state-service'],
      async init(context) {
        const handler = new TodoUpdateHandler();
        await handler.init(context);
      },
    },
    
    // Workspace 模块
    {
      name: 'workspace-snapshot-service',
      dependencies: ['communication-manager'],
      init(context) {
        const service = new WorkspaceSnapshotService(context);
        context.injector.register('workspace-snapshot-service', service);
      },
    },
    
    {
      name: 'workspace-env-service',
      dependencies: [],
      init(context) {
        const service = new WorkspaceEnvService(context);
        context.injector.register('workspace-env-service', service);
      },
    },
    
    {
      name: 'workspace-manager',
      dependencies: [],
      async init(context) {
        const manager = new WorkspaceManager();
        await manager.init(context);
      },
    },
    
    // Session 模块
    {
      name: 'session-state-service',
      dependencies: [],
      init(context) {
        const service = new SessionStateService(context);
        context.injector.register('session-state-service', service);
      },
    },
    
    {
      name: 'session-persistence-service',
      dependencies: [],
      init(context) {
        const service = new SessionPersistenceService(context);
        context.injector.register('session-persistence-service', service);
      },
    },
    
    {
      name: 'session-manager',
      dependencies: [],
      async init(context) {
        const manager = new SessionManager();
        await manager.init(context);
      },
    },
    
    // Command 模块
    {
      name: 'command-validator',
      dependencies: [],
      init(context) {
        const validator = new CommandValidator(context);
        context.injector.register('command-validator', validator);
      },
    },
    
    {
      name: 'command-executor',
      dependencies: ['communication-manager'],
      init(context) {
        const executor = new CommandExecutor(context);
        context.injector.register('command-executor', executor);
      },
    },
    
    {
      name: 'command-manager',
      dependencies: [],
      async init(context) {
        const manager = new CommandManager();
        await manager.init(context);
      },
    },
    
    // Config 模块
    {
      name: 'config-validator',
      dependencies: [],
      init(context) {
        const validator = new ConfigValidator(context);
        context.injector.register('config-validator', validator);
      },
    },
    
    {
      name: 'config-service',
      dependencies: [],
      init(context) {
        const service = new ConfigService(context);
        context.injector.register('config-service', service);
      },
    },
    
    {
      name: 'config-manager',
      dependencies: [],
      async init(context) {
        const manager = new ConfigManager();
        await manager.init(context);
      },
    },
    
    // Tool 模块
    {
      name: 'tool-registry',
      dependencies: [],
      init(context) {
        const registry = new ToolRegistry(context);
        context.injector.register('tool-registry', registry);
      },
    },
    
    {
      name: 'tool-executor',
      dependencies: ['communication-manager'],
      init(context) {
        const executor = new ToolExecutor(context);
        context.injector.register('tool-executor', executor);
      },
    },
    
    {
      name: 'tool-manager',
      dependencies: ['communication-manager'],
      async init(context) {
        const manager = new ToolManager();
        await manager.init(context);
      },
    },
    
    // User 模块
    {
      name: 'user-service',
      dependencies: [],
      init(context) {
        const service = new UserService(context);
        context.injector.register('user-service', service);
      },
    },
    
    {
      name: 'user-manager',
      dependencies: [],
      async init(context) {
        const manager = new UserManager();
        await manager.init(context);
      },
    },
  ];
}

