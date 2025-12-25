/**
 * 用户登录 TreeView
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { localService } from '../communication/local-service';

/**
 * 用户信息接口
 */
export interface UserInfo {
  userId: string;
  username?: string;
  password?: string; // 密码（存储时已加密）
  loginTime?: string;
  lastActiveTime?: string;
  isLoggedIn: boolean;
}

/**
 * 用户 TreeItem
 */
export class UserTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly userInfo?: UserInfo
  ) {
    super(label, collapsibleState);
    
    if (userInfo?.isLoggedIn) {
      this.iconPath = new vscode.ThemeIcon('account');
      this.description = '已登录';
      this.contextValue = 'userLoggedIn';
    } else {
      this.iconPath = new vscode.ThemeIcon('sign-in');
      this.description = '未登录';
      this.contextValue = 'userNotLoggedIn';
    }
    
    this.tooltip = userInfo?.isLoggedIn 
      ? `用户: ${userInfo.userId}\n登录时间: ${userInfo.loginTime || '未知'}`
      : '点击登录';
  }
}

/**
 * 用户数据存储管理器（本地文本数据库）
 */
class UserDataStore {
  private readonly dataDir: string;
  private readonly dataFile: string;
  
  constructor() {
    // 使用扩展的全局存储路径
    const globalStoragePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || 
                               path.join(process.env.HOME || process.env.USERPROFILE || '', '.aicoding');
    this.dataDir = path.join(globalStoragePath, '.aicoding');
    this.dataFile = path.join(this.dataDir, 'users.json');
    
    // 确保目录存在
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }
  
  /**
   * 读取用户数据
   */
  readUsers(): Record<string, UserInfo> {
    try {
      if (fs.existsSync(this.dataFile)) {
        const content = fs.readFileSync(this.dataFile, 'utf-8');
        return JSON.parse(content);
      }
    } catch (error) {
      console.error('[UserDataStore] 读取用户数据失败:', error);
    }
    return {};
  }
  
  /**
   * 保存用户数据
   */
  saveUsers(users: Record<string, UserInfo>): void {
    try {
      fs.writeFileSync(this.dataFile, JSON.stringify(users, null, 2), 'utf-8');
    } catch (error) {
      console.error('[UserDataStore] 保存用户数据失败:', error);
      vscode.window.showErrorMessage(`保存用户数据失败: ${error}`);
    }
  }
  
  /**
   * 获取当前登录用户
   */
  getCurrentUser(): UserInfo | null {
    const users = this.readUsers();
    for (const user of Object.values(users)) {
      if (user.isLoggedIn) {
        return user;
      }
    }
    return null;
  }
  
  /**
   * 设置用户登录状态
   */
  setUserLogin(userId: string, isLoggedIn: boolean, password?: string): void {
    const users = this.readUsers();
    const now = new Date().toISOString();
    
    if (!users[userId]) {
      users[userId] = {
        userId,
        isLoggedIn: false
      };
    }
    
    // 如果提供了密码，保存密码（加密）
    if (password) {
      users[userId].password = Buffer.from(password).toString('base64');
    }
    
    users[userId].isLoggedIn = isLoggedIn;
    if (isLoggedIn) {
      users[userId].loginTime = now;
    }
    users[userId].lastActiveTime = now;
    
    // 确保只有一个用户登录
    if (isLoggedIn) {
      for (const [id, user] of Object.entries(users)) {
        if (id !== userId && user.isLoggedIn) {
          user.isLoggedIn = false;
        }
      }
    }
    
    this.saveUsers(users);
  }
}

/**
 * 用户 TreeView Provider
 */
export class UserTreeProvider implements vscode.TreeDataProvider<UserTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<UserTreeItem | undefined | null | void> = 
    new vscode.EventEmitter<UserTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<UserTreeItem | undefined | null | void> = 
    this._onDidChangeTreeData.event;
  
  private dataStore: UserDataStore;
  private defaultUserId = '18300676767';
  
  constructor() {
    this.dataStore = new UserDataStore();
    // 初始化默认用户到数据库
    this.initializeDefaultUser();
  }
  
  /**
   * 初始化默认用户
   */
  private initializeDefaultUser(): void {
    const users = this.dataStore.readUsers();
    if (!users[this.defaultUserId]) {
      // 创建默认用户，密码为 111111
      this.dataStore.setUserLogin(this.defaultUserId, false, '111111');
    }
  }
  
  /**
   * 刷新 TreeView
   */
  refresh(): void {
    this._onDidChangeTreeData.fire();
  }
  
  /**
   * 获取 TreeItem
   */
  getTreeItem(element: UserTreeItem): vscode.TreeItem {
    return element;
  }
  
  /**
   * 获取子节点
   */
  getChildren(element?: UserTreeItem): Thenable<UserTreeItem[]> {
    if (!element) {
      // 根节点：显示当前用户状态
      const currentUser = this.dataStore.getCurrentUser();
      
      if (currentUser) {
        // 已登录：显示用户信息
        return Promise.resolve([
          new UserTreeItem(
            `用户: ${currentUser.userId}`,
            vscode.TreeItemCollapsibleState.Collapsed,
            currentUser
          )
        ]);
      } else {
        // 未登录：显示登录选项
        const loginItem = new UserTreeItem(
          '未登录',
          vscode.TreeItemCollapsibleState.None,
          { userId: '', isLoggedIn: false }
        );
        // 添加命令，点击时触发登录
        loginItem.command = {
          command: 'aicoding.userLogin',
          title: '登录'
        };
        return Promise.resolve([loginItem]);
      }
    } else {
      // 子节点：显示用户详细信息
      if (element.userInfo?.isLoggedIn) {
        const user = element.userInfo;
        return Promise.resolve([
          new UserTreeItem(
            `用户ID: ${user.userId}`,
            vscode.TreeItemCollapsibleState.None,
            user
          ),
          new UserTreeItem(
            `登录时间: ${user.loginTime || '未知'}`,
            vscode.TreeItemCollapsibleState.None,
            user
          ),
          new UserTreeItem(
            `最后活跃: ${user.lastActiveTime || '未知'}`,
            vscode.TreeItemCollapsibleState.None,
            user
          )
        ]);
      }
    }
    
    return Promise.resolve([]);
  }
  
  /**
   * 登录用户
   */
  async login(userId?: string): Promise<void> {
    // 显示登录对话框
    const inputUserId = await vscode.window.showInputBox({
      prompt: '请输入用户ID',
      placeHolder: '例如: 18300676767',
      value: userId || this.defaultUserId,
      ignoreFocusOut: true
    });
    
    if (!inputUserId) {
      return; // 用户取消
    }
    
    // 显示密码输入框
    const password = await vscode.window.showInputBox({
      prompt: '请输入密码',
      placeHolder: '请输入密码',
      password: true,
      ignoreFocusOut: true
    });
    
    if (!password) {
      return; // 用户取消
    }
    
    // 验证密码
    const isValid = await this.verifyPassword(inputUserId, password);
    if (!isValid) {
      vscode.window.showErrorMessage('密码错误，登录失败');
      return;
    }
    
    // 登录成功
    this.dataStore.setUserLogin(inputUserId, true, password);
    this.refresh();
    
    vscode.window.showInformationMessage(`用户 ${inputUserId} 已登录`);
    
    // 通知后端用户已登录
    await this.notifyBackendUserLogin(inputUserId);
  }
  
  /**
   * 验证密码
   */
  private async verifyPassword(userId: string, password: string): Promise<boolean> {
    // 从本地数据库读取用户信息
    const users = this.dataStore.readUsers();
    const user = users[userId];
    
    // 如果用户存在，验证密码
    if (user && user.password) {
      // 简单比较（实际应该使用加密比较）
      return user.password === this.hashPassword(password);
    }
    
    // 默认用户验证
    if (userId === this.defaultUserId) {
      return password === '111111';
    }
    
    // 新用户，保存密码
    return true;
  }
  
  /**
   * 简单的密码哈希（实际应该使用更安全的方法）
   */
  private hashPassword(password: string): string {
    // 简单的哈希，实际应该使用 crypto
    return Buffer.from(password).toString('base64');
  }
  
  /**
   * 登出用户
   */
  async logout(): Promise<void> {
    const currentUser = this.dataStore.getCurrentUser();
    if (currentUser) {
      this.dataStore.setUserLogin(currentUser.userId, false);
      this.refresh();
      vscode.window.showInformationMessage(`用户 ${currentUser.userId} 已登出`);
    }
  }
  
  /**
   * 获取当前登录用户
   */
  getCurrentUser(): UserInfo | null {
    return this.dataStore.getCurrentUser();
  }
  
  /**
   * 通知后端用户登录
   */
  private async notifyBackendUserLogin(userId: string): Promise<void> {
    try {
      // 可以通过 localService 发送用户登录事件
      // 这里暂时只记录日志
      console.log(`[UserTreeProvider] 用户 ${userId} 已登录，通知后端`);
    } catch (error) {
      console.error('[UserTreeProvider] 通知后端失败:', error);
    }
  }
}

