/**
 * 向量引擎接口实现
 */

import { VectorStore, EmbeddingModel } from './types';
import { ChromaDBStore, ChromaDBConfig } from './chromadb/client';
import { createEmbeddingModel } from './embedding/generator';
import { EmbeddingModelConfig } from './embedding/models';

/**
 * 向量引擎配置
 */
export interface VectorEngineConfig {
  store: {
    provider: 'chromadb';
    config: ChromaDBConfig;
  };
  embedding: EmbeddingModelConfig;
}

/**
 * 向量引擎实现
 */
export class VectorEngine {
  private store: VectorStore;
  private embeddingModel: EmbeddingModel;

  constructor(
    workspaceRoot: string,
    config: VectorEngineConfig
  ) {
    // 创建嵌入模型
    this.embeddingModel = createEmbeddingModel(config.embedding);

    // 创建向量存储
    switch (config.store.provider) {
      case 'chromadb':
        this.store = new ChromaDBStore(
          this.embeddingModel,
          workspaceRoot,
          config.store.config
        );
        break;
      default:
        throw new Error(`Unsupported vector store provider: ${config.store.provider}`);
    }
  }

  /**
   * 获取向量存储实例
   */
  getStore(): VectorStore {
    return this.store;
  }

  /**
   * 获取嵌入模型实例
   */
  getEmbeddingModel(): EmbeddingModel {
    return this.embeddingModel;
  }
}

