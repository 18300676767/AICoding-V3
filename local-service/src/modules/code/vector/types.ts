/**
 * 向量数据库相关类型定义
 */

/**
 * 代码实体（简化版，不使用 AST 解析）
 */
export interface CodeEntity {
  id: string;                    // 唯一标识（基于文件路径和内容哈希）
  type: 'file' | 'chunk';        // 实体类型：文件或代码块
  name: string;                  // 名称（文件名或代码块描述）
  path: string;                  // 文件路径（相对路径，使用正斜杠）
  content: string;               // 内容（文件内容或代码块内容）
  language?: string;             // 编程语言
  metadata: {
    size?: number;               // 文件大小（字节）
    lines?: number;              // 行数
    lastModified?: string;       // 最后修改时间（ISO 字符串）
    docComment?: string;         // 文档注释（如果有）
  };
  vectorId?: string;            // 向量数据库 ID
  embedding?: number[];         // 向量嵌入（可选，用于缓存）
}

/**
 * 向量存储接口
 */
export interface VectorStore {
  /**
   * 插入或更新实体向量
   */
  upsert(entities: CodeEntity[]): Promise<void>;

  /**
   * 根据 ID 删除向量
   */
  delete(ids: string[]): Promise<void>;

  /**
   * 语义搜索
   * @param query 查询文本
   * @param topK 返回前 K 个结果
   * @param filter 可选的过滤条件
   */
  search(
    query: string,
    topK: number,
    filter?: VectorSearchFilter
  ): Promise<VectorSearchResult[]>;

  /**
   * 根据向量 ID 查询实体
   */
  getByIds(ids: string[]): Promise<CodeEntity[]>;
}

/**
 * 向量搜索过滤条件
 */
export interface VectorSearchFilter {
  path?: string;                // 路径匹配（支持通配符）
  language?: string;            // 语言过滤
  type?: 'file' | 'chunk';      // 类型过滤
}

/**
 * 向量搜索结果
 */
export interface VectorSearchResult {
  entity: CodeEntity;
  score: number;                // 相似度分数（0-1）
  distance?: number;            // 距离（可选）
}

/**
 * 向量嵌入模型接口
 */
export interface EmbeddingModel {
  /**
   * 生成单个文本的向量
   */
  embed(text: string): Promise<number[]>;

  /**
   * 批量生成向量
   */
  embedBatch(texts: string[]): Promise<number[][]>;

  /**
   * 获取向量维度
   */
  getDimension(): number;
}

