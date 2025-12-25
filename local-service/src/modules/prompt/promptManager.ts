import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import { logger } from '../observability/logger';

export interface PromptDefinition {
  role: 'system' | 'user' | 'assistant';
  title?: string;
  description?: string;
  content: string;
}

interface PromptConfigFile {
  prompts: Record<string, PromptDefinition>;
}

class PromptManager {
  private prompts: Map<string, PromptDefinition> = new Map();
  private loaded = false;
  private readonly configPath: string;

  constructor() {
    const envPath = process.env.PROMPTS_FILE;
    const defaultPath = path.resolve(process.cwd(), 'prompts/prompts.yaml');
    this.configPath = envPath
      ? path.resolve(envPath)
      : defaultPath;
  }

  private loadPrompts() {
    if (this.loaded) {
      return;
    }
    try {
      if (!fs.existsSync(this.configPath)) {
        throw new Error(`提示词配置文件不存在: ${this.configPath}`);
      }
      const fileContent = fs.readFileSync(this.configPath, 'utf-8');
      const parsed = yaml.load(fileContent) as PromptConfigFile;
      if (!parsed || typeof parsed !== 'object' || !parsed.prompts) {
        throw new Error('提示词配置文件格式不正确，需要包含 prompts 节点');
      }
      Object.entries(parsed.prompts).forEach(([key, value]) => {
        if (!value || typeof value !== 'object' || !value.content) {
          logger.warn('prompt.manager', 'prompt.invalid', '忽略无效的提示词配置', { key });
          return;
        }
        this.prompts.set(key, value);
      });
      logger.info('prompt.manager', 'prompt.loaded', '提示词配置加载完成', {
        path: this.configPath,
        count: this.prompts.size
      });
      this.loaded = true;
    } catch (error: any) {
      logger.error('prompt.manager', 'prompt.load.error', error.message || 'Unknown error', {
        path: this.configPath
      });
      throw error;
    }
  }

  public getPrompt(key: string = 'default'): PromptDefinition {
    this.loadPrompts();
    const prompt = this.prompts.get(key);
    if (!prompt) {
      throw new Error(`提示词 ${key} 未定义`);
    }
    return prompt;
  }

  public listPromptKeys(): string[] {
    this.loadPrompts();
    return Array.from(this.prompts.keys());
  }
}

export const promptManager = new PromptManager();
