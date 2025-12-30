/**
 * 用户服务
 * 
 * 管理用户认证、状态和持久化
 */

import { ModuleContext } from '../../../core/types';
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

/**
 * 用户信息接口
 */
export interface UserInfo {
  /** 用户 ID */
  userId: string;
  
  /** 用户名 */
  username?: string;
  
  /** 密码（存储时已加密） */
  password?: string;
  
  /** 登录时间 */
  loginTime?: string;
  
  /** 最后活动时间 */
  lastActiveTime?: string;
  
  /** 是否已登录 */
  isLoggedIn: boolean;
  
  /** 用户元数据 */
  metadata?: Record<string, any>;
}

/**
 * 用户服务类
 */
export class UserService {
  private context: ModuleContext;
  private vscode: typeof vscode;
  private users: Map<string, UserInfo> = new Map();
  private currentUserId: string | null = null;
  private storagePath: string | null = null;

  constructor(context: ModuleContext) {
    this.context = context;
    this.vscode = context.vscode;

    // 获取存储路径
    if (context.extensionContext) {
      this.storagePath = path.join(
        context.extensionContext.globalStorageUri.fsPath,
        'users.json'
      );
    }

    // 加载用户数据
    this.loadUsers();
  }

  /**
   * 登录用户
   * @param userId 用户 ID
   * @param password 密码（可选）
   * @returns 是否成功
   */
  async login(userId: string, password?: string): Promise<boolean> {
    try {
      // 如果提供了密码，验证密码
      if (password) {
        const user = this.users.get(userId);
        if (user && user.password) {
          const encryptedPassword = Buffer.from(password).toString('base64');
          if (user.password !== encryptedPassword) {
            throw new Error('密码错误');
          }
        }
      }

      // 设置用户登录状态
      const user = this.users.get(userId) || {
        userId,
        isLoggedIn: false,
      };

      const now = new Date().toISOString();
      user.isLoggedIn = true;
      user.loginTime = now;
      user.lastActiveTime = now;

      // 如果提供了密码，保存密码（加密）
      if (password) {
        user.password = Buffer.from(password).toString('base64');
      }

      this.users.set(userId, user);
      this.currentUserId = userId;

      // 确保只有一个用户登录
      for (const [id, u] of this.users.entries()) {
        if (id !== userId && u.isLoggedIn) {
          u.isLoggedIn = false;
          this.users.set(id, u);
        }
      }

      // 保存用户数据
      await this.saveUsers();

      // 发送登录成功事件
      this.context.eventBus.emit('user:logged-in', {
        userId,
        user,
      });

      return true;
    } catch (error: any) {
      console.error('[UserService] Login failed:', error);
      
      // 发送登录失败事件
      this.context.eventBus.emit('user:login:error', {
        userId,
        error: error.message || String(error),
      });

      return false;
    }
  }

  /**
   * 登出用户
   * @param userId 用户 ID（可选，默认当前用户）
   */
  async logout(userId?: string): Promise<void> {
    const targetUserId = userId || this.currentUserId;
    if (!targetUserId) {
      return;
    }

    const user = this.users.get(targetUserId);
    if (user) {
      user.isLoggedIn = false;
      user.lastActiveTime = new Date().toISOString();
      this.users.set(targetUserId, user);

      if (this.currentUserId === targetUserId) {
        this.currentUserId = null;
      }

      // 保存用户数据
      await this.saveUsers();

      // 发送登出事件
      this.context.eventBus.emit('user:logged-out', {
        userId: targetUserId,
      });
    }
  }

  /**
   * 获取当前登录用户
   * @returns 用户信息
   */
  getCurrentUser(): UserInfo | null {
    if (!this.currentUserId) {
      return null;
    }
    return this.users.get(this.currentUserId) || null;
  }

  /**
   * 获取用户
   * @param userId 用户 ID
   * @returns 用户信息
   */
  getUser(userId: string): UserInfo | null {
    return this.users.get(userId) || null;
  }

  /**
   * 获取所有用户
   * @returns 用户列表
   */
  getAllUsers(): UserInfo[] {
    return Array.from(this.users.values());
  }

  /**
   * 更新用户信息
   * @param userId 用户 ID
   * @param updates 更新内容
   */
  async updateUser(
    userId: string,
    updates: Partial<UserInfo>
  ): Promise<void> {
    const user = this.users.get(userId);
    if (!user) {
      throw new Error(`User ${userId} not found`);
    }

    Object.assign(user, updates);
    user.lastActiveTime = new Date().toISOString();
    this.users.set(userId, user);

    // 保存用户数据
    await this.saveUsers();

    // 发送用户更新事件
    this.context.eventBus.emit('user:updated', {
      userId,
      user,
    });
  }

  /**
   * 创建用户
   * @param userId 用户 ID
   * @param username 用户名
   * @param password 密码（可选）
   */
  async createUser(
    userId: string,
    username?: string,
    password?: string
  ): Promise<void> {
    if (this.users.has(userId)) {
      throw new Error(`User ${userId} already exists`);
    }

    const user: UserInfo = {
      userId,
      username,
      isLoggedIn: false,
    };

    if (password) {
      user.password = Buffer.from(password).toString('base64');
    }

    this.users.set(userId, user);

    // 保存用户数据
    await this.saveUsers();

    // 发送用户创建事件
    this.context.eventBus.emit('user:created', {
      userId,
      user,
    });
  }

  /**
   * 删除用户
   * @param userId 用户 ID
   */
  async deleteUser(userId: string): Promise<void> {
    if (!this.users.has(userId)) {
      return;
    }

    this.users.delete(userId);

    if (this.currentUserId === userId) {
      this.currentUserId = null;
    }

    // 保存用户数据
    await this.saveUsers();

    // 发送用户删除事件
    this.context.eventBus.emit('user:deleted', {
      userId,
    });
  }

  /**
   * 检查用户是否已登录
   * @param userId 用户 ID（可选，默认当前用户）
   * @returns 是否已登录
   */
  isLoggedIn(userId?: string): boolean {
    const targetUserId = userId || this.currentUserId;
    if (!targetUserId) {
      return false;
    }

    const user = this.users.get(targetUserId);
    return user?.isLoggedIn || false;
  }

  /**
   * 加载用户数据
   */
  private loadUsers(): void {
    if (!this.storagePath) {
      return;
    }

    try {
      if (!fs.existsSync(this.storagePath)) {
        return;
      }

      const content = fs.readFileSync(this.storagePath, 'utf-8');
      const data = JSON.parse(content);

      if (data.users && typeof data.users === 'object') {
        for (const [userId, userInfo] of Object.entries(data.users)) {
          this.users.set(userId, userInfo as UserInfo);
        }
      }

      // 恢复当前登录用户
      if (data.currentUserId) {
        const user = this.users.get(data.currentUserId);
        if (user && user.isLoggedIn) {
          this.currentUserId = data.currentUserId;
        }
      }
    } catch (error) {
      console.error('[UserService] Failed to load users:', error);
    }
  }

  /**
   * 保存用户数据
   */
  private async saveUsers(): Promise<void> {
    if (!this.storagePath) {
      return;
    }

    try {
      // 确保目录存在
      const dir = path.dirname(this.storagePath);
      await fs.promises.mkdir(dir, { recursive: true });

      // 准备数据
      const users: Record<string, UserInfo> = {};
      for (const [userId, userInfo] of this.users.entries()) {
        users[userId] = userInfo;
      }

      const data = {
        users,
        currentUserId: this.currentUserId,
        lastSavedAt: new Date().toISOString(),
      };

      // 保存到文件
      await fs.promises.writeFile(
        this.storagePath,
        JSON.stringify(data, null, 2),
        'utf-8'
      );
    } catch (error) {
      console.error('[UserService] Failed to save users:', error);
    }
  }
}

