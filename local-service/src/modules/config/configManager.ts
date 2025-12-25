/**
 * 配置管理器
 * 统一管理所有服务的配置（Ollama、ChromaDB、向量模型等）
 */

import * as fs from 'fs/promises';
import * as path from 'path';

/**
 * 服务配置接口
 */
export interface ServiceConfig {
  ollama: {
    baseURL: string;
    defaultModel: string;
    timeout: number;
  };
  chromadb: {
    host: string;
    port: number;
    collectionName: string;
    enabled: boolean;
  };
  embedding: {
    provider: 'local' | 'openai' | 'ollama';
    model: string;
    apiKey?: string;
    apiUrl?: string;
    dimension?: number;
  };
  vector: {
    enabled: boolean;
    autoIndex: boolean;
    maxFileSize: number;        // 最大文件大小（字节），超过不索引
    chunkSize: number;           // 代码块大小（字符）
  };
}

/**
 * 默认配置
 */
const DEFAULT_CONFIG: ServiceConfig = {
  ollama: {
    baseURL: 'http://127.0.0.1:11434',
    defaultModel: 'llama3.1:8b',
    timeout: 60000
  },
  chromadb: {
    host: 'localhost',
    port: 8000,
    collectionName: 'code_entities',
    enabled: false
  },
  embedding: {
    provider: 'local',
    model: 'all-MiniLM-L6-v2',
    dimension: 384
  },
  vector: {
    enabled: false,
    autoIndex: false,
    maxFileSize: 1024 * 1024,    // 1MB
    chunkSize: 2000
  }
};

/**
 * 配置管理器类
 */
export class ConfigManager {
  private configPath: string;
  private config: ServiceConfig;
  private workspaceRoot: string;

  constructor(workspaceRoot: string) {
    this.workspaceRoot = workspaceRoot;
    this.configPath = path.join(workspaceRoot, '.aicoding', 'config.json');
    this.config = { ...DEFAULT_CONFIG };
  }

  /**
   * 加载配置
   */
  async load(): Promise<ServiceConfig> {
    try {
      const configDir = path.dirname(this.configPath);
      await fs.mkdir(configDir, { recursive: true });

      const content = await fs.readFile(this.configPath, 'utf-8');
      const savedConfig = JSON.parse(content);
      
      // 合并默认配置和保存的配置
      this.config = this.mergeConfig(DEFAULT_CONFIG, savedConfig);
      return this.config;
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        // 配置文件不存在，使用默认配置并保存
        await this.save();
        return this.config;
      }
      throw error;
    }
  }

  /**
   * 保存配置
   */
  async save(): Promise<void> {
    const configDir = path.dirname(this.configPath);
    await fs.mkdir(configDir, { recursive: true });
    await fs.writeFile(this.configPath, JSON.stringify(this.config, null, 2), 'utf-8');
  }

  /**
   * 获取配置
   */
  getConfig(): ServiceConfig {
    return { ...this.config };
  }

  /**
   * 更新配置
   */
  async updateConfig(updates: Partial<ServiceConfig>): Promise<void> {
    this.config = this.mergeConfig(this.config, updates);
    await this.save();
  }

  /**
   * 更新特定服务配置
   */
  async updateServiceConfig<K extends keyof ServiceConfig>(
    service: K,
    updates: Partial<ServiceConfig[K]>
  ): Promise<void> {
    this.config[service] = { ...this.config[service], ...updates } as ServiceConfig[K];
    await this.save();
  }

  /**
   * 获取配置路径
   */
  getConfigPath(): string {
    return this.configPath;
  }

  /**
   * 合并配置（深度合并）
   */
  private mergeConfig(target: ServiceConfig, source: Partial<ServiceConfig>): ServiceConfig {
    const merged = { ...target };
    
    if (source.ollama) {
      merged.ollama = { ...target.ollama, ...source.ollama };
    }
    if (source.chromadb) {
      merged.chromadb = { ...target.chromadb, ...source.chromadb };
    }
    if (source.embedding) {
      merged.embedding = { ...target.embedding, ...source.embedding };
    }
    if (source.vector) {
      merged.vector = { ...target.vector, ...source.vector };
    }

    return merged;
  }

  /**
   * 验证配置
   */
  validateConfig(config: Partial<ServiceConfig>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (config.ollama) {
      if (config.ollama.baseURL && !this.isValidUrl(config.ollama.baseURL)) {
        errors.push('Ollama baseURL must be a valid URL');
      }
      if (config.ollama.timeout && config.ollama.timeout < 0) {
        errors.push('Ollama timeout must be positive');
      }
    }

    if (config.chromadb) {
      if (config.chromadb.port && (config.chromadb.port < 1 || config.chromadb.port > 65535)) {
        errors.push('ChromaDB port must be between 1 and 65535');
      }
    }

    if (config.embedding) {
      if (config.embedding.provider === 'openai' && !config.embedding.apiKey) {
        errors.push('OpenAI API key is required when using OpenAI embedding');
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * 验证 URL
   */
  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }
}

