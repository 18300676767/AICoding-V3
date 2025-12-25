/**
 * 用户数据存储（本地文本数据库）
 */

import * as fs from 'fs';
import * as path from 'path';
import { InteractionHistory } from './behaviorAnalyzer';
import { UserProfile } from './profile';

/**
 * 用户信息接口
 */
export interface UserData {
  userId: string;
  username?: string;
  password?: string; // 密码（base64编码）
  loginTime?: string;
  lastActiveTime?: string;
  isLoggedIn?: boolean;
  profile?: UserProfile;
}

/**
 * 用户数据存储
 */
export class UserDataStore {
  private readonly dataDir: string;
  private readonly usersFile: string;
  private readonly historyFile: string;
  
  constructor(workspaceRoot: string) {
    // 在工作区根目录下创建 .aicoding 目录
    this.dataDir = path.join(workspaceRoot, '.aicoding');
    this.usersFile = path.join(this.dataDir, 'users.json');
    this.historyFile = path.join(this.dataDir, 'interaction_history.json');
    
    // 确保目录存在
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }
  
  /**
   * 验证用户密码
   */
  verifyPassword(userId: string, password: string): boolean {
    const users = this.readUsers();
    const user = users[userId];
    
    // 如果用户存在，验证密码
    if (user && user.password) {
      const hashedPassword = Buffer.from(password).toString('base64');
      return user.password === hashedPassword;
    }
    
    // 默认用户验证
    if (userId === '18300676767') {
      return password === '111111';
    }
    
    return false;
  }
  
  /**
   * 创建或更新用户
   */
  createOrUpdateUser(userId: string, password: string, username?: string): void {
    const users = this.readUsers();
    const hashedPassword = Buffer.from(password).toString('base64');
    
    if (!users[userId]) {
      users[userId] = {
        userId,
        password: hashedPassword,
        username,
        isLoggedIn: false
      };
    } else {
      users[userId].password = hashedPassword;
      if (username) {
        users[userId].username = username;
      }
    }
    
    this.saveUsers(users);
  }
  
  /**
   * 读取用户数据
   */
  readUsers(): Record<string, UserData> {
    try {
      if (fs.existsSync(this.usersFile)) {
        const content = fs.readFileSync(this.usersFile, 'utf-8');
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
  saveUsers(users: Record<string, UserData>): void {
    try {
      fs.writeFileSync(this.usersFile, JSON.stringify(users, null, 2), 'utf-8');
    } catch (error) {
      console.error('[UserDataStore] 保存用户数据失败:', error);
    }
  }
  
  /**
   * 读取交互历史
   */
  readInteractionHistory(userId: string): InteractionHistory[] {
    try {
      if (fs.existsSync(this.historyFile)) {
        const content = fs.readFileSync(this.historyFile, 'utf-8');
        const allHistory = JSON.parse(content);
        return allHistory[userId] || [];
      }
    } catch (error) {
      console.error('[UserDataStore] 读取交互历史失败:', error);
    }
    return [];
  }
  
  /**
   * 保存交互历史
   */
  saveInteractionHistory(userId: string, history: InteractionHistory[]): void {
    try {
      let allHistory: Record<string, InteractionHistory[]> = {};
      if (fs.existsSync(this.historyFile)) {
        const content = fs.readFileSync(this.historyFile, 'utf-8');
        allHistory = JSON.parse(content);
      }
      allHistory[userId] = history;
      fs.writeFileSync(this.historyFile, JSON.stringify(allHistory, null, 2), 'utf-8');
    } catch (error) {
      console.error('[UserDataStore] 保存交互历史失败:', error);
    }
  }
  
  /**
   * 追加交互历史
   */
  appendInteractionHistory(userId: string, interaction: InteractionHistory): void {
    const history = this.readInteractionHistory(userId);
    history.push(interaction);
    // 只保留最近100条
    if (history.length > 100) {
      history.shift();
    }
    this.saveInteractionHistory(userId, history);
  }
  
  /**
   * 读取用户画像
   */
  readUserProfile(userId: string): UserProfile | null {
    try {
      const users = this.readUsers();
      return users[userId]?.profile || null;
    } catch (error) {
      console.error('[UserDataStore] 读取用户画像失败:', error);
      return null;
    }
  }
  
  /**
   * 保存用户画像
   */
  saveUserProfile(userId: string, profile: UserProfile): void {
    try {
      const users = this.readUsers();
      if (!users[userId]) {
        users[userId] = {
          userId,
          isLoggedIn: false
        };
      }
      users[userId].profile = profile;
      this.saveUsers(users);
    } catch (error) {
      console.error('[UserDataStore] 保存用户画像失败:', error);
    }
  }
}

