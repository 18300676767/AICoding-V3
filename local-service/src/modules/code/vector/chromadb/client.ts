/**
 * ChromaDB HTTP 客户端实现
 */

import axios, { AxiosInstance } from 'axios';
import { VectorStore, CodeEntity, VectorSearchResult, VectorSearchFilter, EmbeddingModel } from '../types';

/**
 * ChromaDB 客户端配置
 */
export interface ChromaDBConfig {
  host?: string;
  port?: number;
  collectionName?: string;
}

/**
 * ChromaDB 向量存储实现
 */
export class ChromaDBStore implements VectorStore {
  private client: AxiosInstance;
  private collectionName: string;
  private embeddingModel: EmbeddingModel;
  private workspaceRoot: string;

  constructor(
    embeddingModel: EmbeddingModel,
    workspaceRoot: string,
    config: ChromaDBConfig = {}
  ) {
    const host = config.host || 'localhost';
    const port = config.port || 8000;
    this.collectionName = config.collectionName || 'code_entities';
    this.embeddingModel = embeddingModel;
    this.workspaceRoot = workspaceRoot;

    this.client = axios.create({
      baseURL: `http://${host}:${port}/api/v2`,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  /**
   * 确保集合存在
   */
  private async ensureCollection(): Promise<void> {
    try {
      // 检查集合是否存在（v2 API 使用不同的端点格式）
      // 先尝试获取集合列表，查找是否存在
      const collectionsResponse = await this.client.get('/collections');
      const collections = collectionsResponse.data?.collections || [];
      const exists = collections.some((c: any) => c.name === this.collectionName || c.id === this.collectionName);
      
      if (!exists) {
        // 集合不存在，创建它（v2 API 格式）
        await this.client.post('/collections', {
          name: this.collectionName,
          metadata: {
            workspaceRoot: this.workspaceRoot
          }
        });
      }
    } catch (error: any) {
      // 如果获取集合列表失败，尝试直接创建（可能集合列表端点不存在）
      if (error.response?.status === 404 || error.response?.status === 405) {
        try {
          await this.client.post('/collections', {
            name: this.collectionName,
            metadata: {
              workspaceRoot: this.workspaceRoot
            }
          });
        } catch (createError: any) {
          // 如果创建也失败，可能是集合已存在，忽略错误
          if (createError.response?.status !== 409) {
            throw createError;
          }
        }
      } else {
        throw error;
      }
    }
  }

  /**
   * 插入或更新实体向量
   */
  async upsert(entities: CodeEntity[]): Promise<void> {
    if (entities.length === 0) {
      return;
    }

    await this.ensureCollection();

    // 生成向量
    const texts = entities.map(e => this.buildEmbeddingText(e));
    const embeddings = await this.embeddingModel.embedBatch(texts);

    // 准备数据
    const ids = entities.map(e => e.id);
    const metadatas = entities.map(e => ({
      path: e.path,
      type: e.type,
      name: e.name,
      language: e.language || '',
      ...e.metadata
    }));

    // 插入到 ChromaDB
    try {
      await this.client.post(`/collections/${this.collectionName}/upsert`, {
        ids,
        embeddings,
        metadatas,
        documents: texts
      });
    } catch (error: any) {
      throw new Error(`ChromaDB upsert failed: ${error.message}`);
    }
  }

  /**
   * 根据 ID 删除向量
   */
  async delete(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    try {
      await this.client.post(`/collections/${this.collectionName}/delete`, {
        ids
      });
    } catch (error: any) {
      throw new Error(`ChromaDB delete failed: ${error.message}`);
    }
  }

  /**
   * 语义搜索
   */
  async search(
    query: string,
    topK: number,
    filter?: VectorSearchFilter
  ): Promise<VectorSearchResult[]> {
    await this.ensureCollection();

    // 生成查询向量
    const queryEmbedding = await this.embeddingModel.embed(query);

    // 构建过滤条件
    const where: Record<string, any> = {};
    if (filter) {
      if (filter.path) {
        // 简单的路径匹配（ChromaDB 支持前缀匹配）
        where.path = { $regex: filter.path.replace(/\*/g, '.*') };
      }
      if (filter.language) {
        where.language = filter.language;
      }
      if (filter.type) {
        where.type = filter.type;
      }
    }

    try {
      const response = await this.client.post(
        `/collections/${this.collectionName}/query`,
        {
          query_embeddings: [queryEmbedding],
          n_results: topK,
          where: Object.keys(where).length > 0 ? where : undefined
        }
      );

      const results: VectorSearchResult[] = [];
      const data = response.data;

      if (data.ids && data.ids[0] && data.distances && data.distances[0]) {
        const ids = data.ids[0];
        const distances = data.distances[0];
        const metadatas = data.metadatas?.[0] || [];
        const documents = data.documents?.[0] || [];

        for (let i = 0; i < ids.length; i++) {
          const metadata = metadatas[i] || {};
          const entity: CodeEntity = {
            id: ids[i],
            type: metadata.type || 'file',
            name: metadata.name || '',
            path: metadata.path || '',
            content: documents[i] || '',
            language: metadata.language,
            metadata: {
              size: metadata.size,
              lines: metadata.lines,
              lastModified: metadata.lastModified,
              docComment: metadata.docComment
            }
          };

          // 将距离转换为相似度分数（余弦距离 -> 相似度）
          const distance = distances[i];
          const score = 1 - distance; // 假设使用余弦距离

          results.push({
            entity,
            score: Math.max(0, Math.min(1, score)),
            distance
          });
        }
      }

      return results;
    } catch (error: any) {
      throw new Error(`ChromaDB search failed: ${error.message}`);
    }
  }

  /**
   * 根据向量 ID 查询实体
   */
  async getByIds(ids: string[]): Promise<CodeEntity[]> {
    if (ids.length === 0) {
      return [];
    }

    try {
      const response = await this.client.post(
        `/collections/${this.collectionName}/get`,
        { ids }
      );

      const entities: CodeEntity[] = [];
      const data = response.data;

      if (data.ids && data.metadatas && data.documents) {
        for (let i = 0; i < data.ids.length; i++) {
          const metadata = data.metadatas[i] || {};
          entities.push({
            id: data.ids[i],
            type: metadata.type || 'file',
            name: metadata.name || '',
            path: metadata.path || '',
            content: data.documents[i] || '',
            language: metadata.language,
            metadata: {
              size: metadata.size,
              lines: metadata.lines,
              lastModified: metadata.lastModified,
              docComment: metadata.docComment
            }
          });
        }
      }

      return entities;
    } catch (error: any) {
      throw new Error(`ChromaDB getByIds failed: ${error.message}`);
    }
  }

  /**
   * 构建用于嵌入的文本
   */
  private buildEmbeddingText(entity: CodeEntity): string {
    // 组合路径、名称和内容用于向量化
    const parts: string[] = [];
    
    if (entity.path) {
      parts.push(`Path: ${entity.path}`);
    }
    
    if (entity.name) {
      parts.push(`Name: ${entity.name}`);
    }
    
    if (entity.metadata?.docComment) {
      parts.push(`Documentation: ${entity.metadata.docComment}`);
    }
    
    // 内容（限制长度，避免过长）
    const contentPreview = entity.content.slice(0, 2000);
    parts.push(`Content: ${contentPreview}`);

    return parts.join('\n\n');
  }
}

