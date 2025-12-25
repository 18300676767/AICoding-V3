/**
 * 配置管理模块
 */

export interface Config {
  port: number;
  workspaceRoot: string;
  maxConcurrent: number;
  defaultTimeout: number;
}

export const config: Config = {
  port: parseInt(process.env.PORT || '3001', 10),
  workspaceRoot: process.env.WORKSPACE_ROOT || process.cwd(),
  maxConcurrent: parseInt(process.env.MAX_CONCURRENT || '2', 10),
  defaultTimeout: parseInt(process.env.DEFAULT_TIMEOUT || '300000', 10)
};

