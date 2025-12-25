/**
 * 向量嵌入模型配置
 */

export interface EmbeddingModelConfig {
  provider: 'local' | 'openai' | 'ollama';
  model?: string;
  apiKey?: string;
  apiUrl?: string;
  dimension?: number;
}

/**
 * 默认模型配置
 */
export const DEFAULT_MODEL_CONFIG: EmbeddingModelConfig = {
  provider: 'local',
  model: 'all-MiniLM-L6-v2',
  dimension: 384
};

/**
 * 模型配置映射
 */
export const MODEL_CONFIGS: Record<string, EmbeddingModelConfig> = {
  'all-MiniLM-L6-v2': {
    provider: 'local',
    model: 'all-MiniLM-L6-v2',
    dimension: 384
  },
  'all-mpnet-base-v2': {
    provider: 'local',
    model: 'all-mpnet-base-v2',
    dimension: 768
  },
  'text-embedding-3-small': {
    provider: 'openai',
    model: 'text-embedding-3-small',
    dimension: 1536
  },
  'text-embedding-3-large': {
    provider: 'openai',
    model: 'text-embedding-3-large',
    dimension: 3072
  }
};

