/**
 * 对话历史向量存储
 * 使用向量数据库存储和检索对话历史
 */

import { logger } from '../observability/logger';
import { VectorStore } from '../code/vector/types';
import { createEmbeddingModel } from '../code/vector/embedding/generator';
import { EmbeddingModelConfig } from '../code/vector/embedding/models';

export interface ConversationMessage {
  id: string;
  topicId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  filePath?: string;
  intent?: string;
  compressedSummary?: string;
}

export interface ConversationSearchResult {
  message: ConversationMessage;
  score: number;
}

/**
 * 对话历史向量存储
 */
export class ConversationStore {
  private vectorStore: VectorStore;
  private embeddingModel: any;
  
  constructor(vectorStore: VectorStore, embeddingModel: any) {
    this.vectorStore = vectorStore;
    this.embeddingModel = embeddingModel;
  }
  
  /**
   * 获取 Collection 名称
   */
  private getCollectionName(userId: string, topicId: string): string {
    return `conversation-${userId}-${topicId}`;
  }
  
  /**
   * 存储对话消息
   */
  async storeMessage(message: ConversationMessage): Promise<void> {
    try {
      const collectionName = this.getCollectionName(message.userId, message.topicId);
      
      // 构建用于向量化的文本
      const text = `${message.role === 'user' ? '用户' : 'AI'}: ${message.content}`;
      
      // 生成向量
      const embedding = await this.embeddingModel.embed(text);
      
      // 存储到向量数据库
      // 注意：metadata 类型限制，我们使用 docComment 字段存储额外信息
      await this.vectorStore.upsert([{
        id: message.id,
        type: 'chunk' as const, // 使用 'chunk' 类型
        name: message.role,
        path: message.filePath || '',
        content: text,
        language: undefined,
        metadata: {
          // 将额外信息编码到 docComment 中（JSON 格式）
          docComment: JSON.stringify({
            topicId: message.topicId,
            userId: message.userId,
            role: message.role,
            timestamp: message.timestamp.toString(),
            intent: message.intent || '',
            compressedSummary: message.compressedSummary || '',
            originalContent: message.content
          })
        }
      }]);
      
      logger.debug('context.store', 'message.stored', '对话消息已存储到向量数据库', {
        messageId: message.id,
        topicId: message.topicId,
        userId: message.userId,
        role: message.role
      });
    } catch (error: any) {
      logger.error('context.store', 'message.store.failed', '存储对话消息失败', {
        messageId: message.id,
        error: error.message
      });
      // 不抛出错误，允许继续执行
    }
  }
  
  /**
   * 从上一轮 Topic 检索相关历史
   */
  async searchPreviousTopic(
    query: string,
    userId: string,
    previousTopicId: string,
    topK: number = 3
  ): Promise<ConversationSearchResult[]> {
    try {
      const collectionName = this.getCollectionName(userId, previousTopicId);
      
      // 使用向量搜索
      const results = await this.vectorStore.search(query, topK, {
        type: 'chunk' // 只搜索对话类型
      });
      
      return results.map(result => {
        // 从 docComment 中解析额外信息
        let extraInfo: any = {};
        try {
          if (result.entity.metadata?.docComment) {
            extraInfo = JSON.parse(result.entity.metadata.docComment);
          }
        } catch (e) {
          // 解析失败，使用默认值
        }
        
        return {
          message: {
            id: result.entity.id,
            topicId: extraInfo.topicId || previousTopicId,
            userId: extraInfo.userId || userId,
            role: (extraInfo.role || 'user') as 'user' | 'assistant',
            content: extraInfo.originalContent || result.entity.content,
            timestamp: parseInt(extraInfo.timestamp || '0'),
            filePath: extraInfo.filePath,
            intent: extraInfo.intent,
            compressedSummary: extraInfo.compressedSummary
          },
          score: result.score
        };
      });
    } catch (error: any) {
      logger.warn('context.store', 'search.previous.failed', '检索上一轮 Topic 失败', {
        userId,
        previousTopicId,
        error: error.message
      });
      return [];
    }
  }
}

/**
 * 创建对话存储实例
 */
export function createConversationStore(
  vectorStore: VectorStore,
  embeddingConfig: EmbeddingModelConfig
): ConversationStore {
  const embeddingModel = createEmbeddingModel(embeddingConfig);
  return new ConversationStore(vectorStore, embeddingModel);
}

