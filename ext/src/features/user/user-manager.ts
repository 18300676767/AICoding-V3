/**
 * User 管理器
 * 
 * 协调用户功能的所有组件
 */

import { IModule, ModuleContext } from '../../core/types';
import { UserService, UserInfo } from './services/user-service';
import * as vscode from 'vscode';

/**
 * User 管理器类
 */
export class UserManager implements IModule {
  name = 'user-manager';
  version = '1.0.0';
  dependencies = [];

  private context: ModuleContext | null = null;
  private userService: UserService | null = null;

  async init(context: ModuleContext): Promise<void> {
    this.context = context;

    // 创建用户服务
    this.userService = new UserService(context);

    // 注册服务
    context.injector.register('user-service', this.userService);

    // 注册命令
    const loginCommand = context.vscode.commands.registerCommand(
      'aicoding.userLogin',
      async () => {
        const userId = await context.vscode.window.showInputBox({
          prompt: '请输入用户ID',
          placeHolder: 'user-id'
        });
        if (userId) {
          const password = await context.vscode.window.showInputBox({
            prompt: '请输入密码',
            placeHolder: 'password',
            password: true
          });
          context.eventBus.emit('user:action:login', { userId, password });
        }
      }
    );

    const logoutCommand = context.vscode.commands.registerCommand(
      'aicoding.userLogout',
      () => {
        context.eventBus.emit('user:action:logout', {});
      }
    );

    const refreshUserCommand = context.vscode.commands.registerCommand(
      'aicoding.refreshUser',
      () => {
        if (this.userService) {
          const user = this.userService.getCurrentUser();
          if (user) {
            context.vscode.window.showInformationMessage(
              `当前用户: ${user.userId} (${user.username || 'N/A'})`
            );
          } else {
            context.vscode.window.showInformationMessage('未登录');
          }
        }
      }
    );

    // 注册到扩展上下文
    if (context.extensionContext) {
      context.extensionContext.subscriptions.push(
        loginCommand,
        logoutCommand,
        refreshUserCommand
      );
    }

    // 监听用户相关事件
    context.eventBus.on('user:action:login', this.handleLogin.bind(this));
    context.eventBus.on('user:action:logout', this.handleLogout.bind(this));
    context.eventBus.on('user:action:create', this.handleCreate.bind(this));
    context.eventBus.on('user:action:update', this.handleUpdate.bind(this));
    context.eventBus.on('user:action:delete', this.handleDelete.bind(this));

    console.log('[UserManager] User manager initialized');
  }

  async destroy(): Promise<void> {
    // 清理资源
  }

  /**
   * 处理用户登录
   */
  private async handleLogin(data: {
    userId: string;
    password?: string;
  }): Promise<void> {
    if (!this.userService || !this.context) {
      return;
    }

    try {
      const success = await this.userService.login(data.userId, data.password);

      if (success) {
        const user = this.userService.getCurrentUser();
        this.context.vscode.window.showInformationMessage(
          `用户 "${data.userId}" 登录成功`
        );
      } else {
        this.context.vscode.window.showErrorMessage(
          `用户 "${data.userId}" 登录失败`
        );
      }
    } catch (error: any) {
      console.error('[UserManager] Login failed:', error);
      this.context.vscode.window.showErrorMessage(
        `登录失败: ${error.message || 'Unknown error'}`
      );
    }
  }

  /**
   * 处理用户登出
   */
  private async handleLogout(data: { userId?: string }): Promise<void> {
    if (!this.userService || !this.context) {
      return;
    }

    try {
      await this.userService.logout(data.userId);

      const userId = data.userId || this.userService.getCurrentUser()?.userId;
      if (userId) {
        this.context.vscode.window.showInformationMessage(
          `用户 "${userId}" 已登出`
        );
      }
    } catch (error: any) {
      console.error('[UserManager] Logout failed:', error);
      this.context.vscode.window.showErrorMessage(
        `登出失败: ${error.message || 'Unknown error'}`
      );
    }
  }

  /**
   * 处理用户创建
   */
  private async handleCreate(data: {
    userId: string;
    username?: string;
    password?: string;
  }): Promise<void> {
    if (!this.userService || !this.context) {
      return;
    }

    try {
      await this.userService.createUser(
        data.userId,
        data.username,
        data.password
      );

      this.context.vscode.window.showInformationMessage(
        `用户 "${data.userId}" 创建成功`
      );
    } catch (error: any) {
      console.error('[UserManager] Create user failed:', error);
      this.context.vscode.window.showErrorMessage(
        `创建用户失败: ${error.message || 'Unknown error'}`
      );
    }
  }

  /**
   * 处理用户更新
   */
  private async handleUpdate(data: {
    userId: string;
    updates: Partial<UserInfo>;
  }): Promise<void> {
    if (!this.userService || !this.context) {
      return;
    }

    try {
      await this.userService.updateUser(data.userId, data.updates);
      this.context.vscode.window.showInformationMessage(
        `用户 "${data.userId}" 更新成功`
      );
    } catch (error: any) {
      console.error('[UserManager] Update user failed:', error);
      this.context.vscode.window.showErrorMessage(
        `更新用户失败: ${error.message || 'Unknown error'}`
      );
    }
  }

  /**
   * 处理用户删除
   */
  private async handleDelete(data: { userId: string }): Promise<void> {
    if (!this.userService || !this.context) {
      return;
    }

    try {
      await this.userService.deleteUser(data.userId);
      this.context.vscode.window.showInformationMessage(
        `用户 "${data.userId}" 已删除`
      );
    } catch (error: any) {
      console.error('[UserManager] Delete user failed:', error);
      this.context.vscode.window.showErrorMessage(
        `删除用户失败: ${error.message || 'Unknown error'}`
      );
    }
  }

  /**
   * 获取用户服务
   * @returns 用户服务
   */
  getUserService(): UserService | null {
    return this.userService;
  }
}

