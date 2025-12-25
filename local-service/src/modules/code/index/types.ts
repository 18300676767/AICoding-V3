/**
 * 索引引擎相关类型定义
 */

import { CodeEntity, VectorSearchResult } from '../vector/types';

/**
 * 索引构建器接口
 */
export interface IndexBuilder {
  /**
   * 构建完整索引
   */
  build(workspaceRoot: string, filePatterns?: string[]): Promise<IndexBuildResult>;

  /**
   * 增量更新索引
   */
  update(workspaceRoot: string, changedFiles: string[]): Promise<IndexUpdateResult>;
}

/**
 * 索引构建结果
 */
export interface IndexBuildResult {
  totalFiles: number;
  totalEntities: number;
  duration: number;
  errors: Array<{
    file: string;
    error: string;
  }>;
}

/**
 * 索引更新结果
 */
export interface IndexUpdateResult {
  updated: number;
  deleted: number;
  duration: number;
  errors: Array<{
    file: string;
    error: string;
  }>;
}

/**
 * 混合检索器接口
 */
export interface HybridSearcher {
  /**
   * 混合检索（向量 + 符号）
   */
  search(
    query: string,
    topK: number,
    options?: SearchOptions
  ): Promise<SearchResult[]>;
}

/**
 * 检索选项
 */
export interface SearchOptions {
  vectorWeight?: number;
  symbolWeight?: number;
  filter?: {
    path?: string;
    language?: string;
    type?: 'file' | 'chunk';
  };
}

/**
 * 检索结果
 */
export interface SearchResult {
  entity: CodeEntity;
  score: number;
  vectorScore?: number;
  symbolScore?: number;
  highlights?: string[];
}
