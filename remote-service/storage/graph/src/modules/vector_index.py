"""
Neo4j 向量索引管理模块
支持创建、删除、查询向量索引
"""

from typing import Any, Dict, List, Optional

from backend.src.logger import get_logger

from .connection import get_connection_manager

logger = get_logger(__name__)


class Neo4jVectorIndex:
    """Neo4j 向量索引管理器"""
    
    # 向量索引配置
    INDEX_CONFIG = {
        "function_embedding": {
            "index_name": "functionEmbeddingIndex",
            "node_label": "Function",
            "property_name": "embedding",
            "dimensions": 1536,  # OpenAI text-embedding-3-small 的维度
            "similarity_function": "cosine",
        },
        "class_embedding": {
            "index_name": "classEmbeddingIndex",
            "node_label": "Class",
            "property_name": "embedding",
            "dimensions": 1536,
            "similarity_function": "cosine",
        },
        "file_embedding": {
            "index_name": "fileEmbeddingIndex",
            "node_label": "File",
            "property_name": "embedding",
            "dimensions": 1536,
            "similarity_function": "cosine",
        },
    }
    
    async def create_indexes(self) -> Dict[str, bool]:
        """
        创建所有向量索引
        
        Returns:
            索引创建结果字典
        """
        results = {}
        manager = get_connection_manager()
        
        if manager._provider != "neo4j":
            logger.warning(
                "vector_index.create.unsupported_provider",
                message="向量索引仅支持 Neo4j",
                provider=manager._provider,
            )
            return results
        
        driver = manager.get_driver()
        if not driver:
            logger.error("vector_index.create.no_driver", message="Neo4j 驱动不可用")
            return results
        
        async with driver.session() as session:
            for index_key, index_config in self.INDEX_CONFIG.items():
                try:
                    result = await self._create_single_index(session, index_config)
                    results[index_key] = result
                except Exception as e:
                    logger.error(
                        "vector_index.create.error",
                        message=f"创建向量索引失败: {index_key}",
                        error=str(e),
                        exc_info=True,
                    )
                    results[index_key] = False
        
        return results
    
    async def _create_single_index(
        self, session: Any, index_config: Dict[str, Any]
    ) -> bool:
        """
        创建单个向量索引
        
        Args:
            session: Neo4j 会话
            index_config: 索引配置
            
        Returns:
            是否创建成功
        """
        index_name = index_config["index_name"]
        node_label = index_config["node_label"]
        property_name = index_config["property_name"]
        dimensions = index_config["dimensions"]
        similarity_function = index_config["similarity_function"]
        
        # 检查索引是否已存在
        check_query = f"""
        SHOW INDEXES
        WHERE name = $index_name
        """
        check_result = await session.run(check_query, index_name=index_name)
        existing_indexes = [record async for record in check_result]
        
        if existing_indexes:
            logger.info(
                "vector_index.already_exists",
                message=f"向量索引已存在: {index_name}",
                index_name=index_name,
            )
            return True
        
        # 创建向量索引（Neo4j 5.x 语法）
        create_query = f"""
        CREATE VECTOR INDEX {index_name} IF NOT EXISTS
        FOR (n:{node_label})
        ON n.{property_name}
        OPTIONS {{
            indexConfig: {{
                `vector.dimensions`: {dimensions},
                `vector.similarity_function`: '{similarity_function}'
            }}
        }}
        """
        
        try:
            await session.run(create_query)
            logger.info(
                "vector_index.created",
                message=f"向量索引创建成功: {index_name}",
                index_name=index_name,
                node_label=node_label,
                property_name=property_name,
                dimensions=dimensions,
            )
            return True
        except Exception as e:
            # Neo4j 5.x 可能不支持向量索引，需要检查版本
            if "vector" in str(e).lower() or "index" in str(e).lower():
                logger.warning(
                    "vector_index.create.version_check",
                    message=f"Neo4j 版本可能不支持向量索引: {str(e)}",
                    index_name=index_name,
                    error=str(e),
                )
            raise
    
    async def drop_index(self, index_name: str) -> bool:
        """
        删除向量索引
        
        Args:
            index_name: 索引名称
            
        Returns:
            是否删除成功
        """
        manager = get_connection_manager()
        
        if manager._provider != "neo4j":
            logger.warning(
                "vector_index.drop.unsupported_provider",
                message="向量索引仅支持 Neo4j",
                provider=manager._provider,
            )
            return False
        
        driver = manager.get_driver()
        if not driver:
            logger.error("vector_index.drop.no_driver", message="Neo4j 驱动不可用")
            return False
        
        drop_query = f"DROP INDEX {index_name} IF EXISTS"
        
        try:
            async with driver.session() as session:
                await session.run(drop_query)
                logger.info(
                    "vector_index.dropped",
                    message=f"向量索引已删除: {index_name}",
                    index_name=index_name,
                )
                return True
        except Exception as e:
            logger.error(
                "vector_index.drop.error",
                message=f"删除向量索引失败: {index_name}",
                error=str(e),
                exc_info=True,
            )
            return False
    
    async def query_similar(
        self,
        index_name: str,
        query_vector: List[float],
        limit: int = 10,
        similarity_threshold: float = 0.7,
        auto_create_index: bool = True,
    ) -> List[Dict[str, Any]]:
        """
        查询相似向量
        
        Args:
            index_name: 索引名称
            query_vector: 查询向量
            limit: 返回结果数量限制
            similarity_threshold: 相似度阈值
            
        Returns:
            相似节点列表
        """
        manager = get_connection_manager()
        
        if manager._provider != "neo4j":
            logger.warning(
                "vector_index.query.unsupported_provider",
                message="向量索引仅支持 Neo4j",
                provider=manager._provider,
            )
            return []
        
        driver = manager.get_driver()
        if not driver:
            logger.error("vector_index.query.no_driver", message="Neo4j 驱动不可用")
            return []
        
        # Neo4j 5.x 向量查询语法
        query = f"""
        CALL db.index.vector.queryNodes($index_name, $limit, $query_vector)
        YIELD node, score
        WHERE score >= $similarity_threshold
        RETURN node, score
        ORDER BY score DESC
        LIMIT $limit
        """
        
        try:
            async with driver.session() as session:
                result = await session.run(
                    query,
                    index_name=index_name,
                    limit=limit,
                    query_vector=query_vector,
                    similarity_threshold=similarity_threshold,
                )
                
                results = []
                async for record in result:
                    node = record["node"]
                    score = record["score"]
                    
                    # 提取节点属性
                    node_props = dict(node.items())
                    results.append({
                        "node_id": node.element_id,
                        "labels": list(node.labels),
                        "properties": node_props,
                        "similarity_score": float(score),
                    })
                
                logger.debug(
                    "vector_index.query.success",
                    message="向量查询成功",
                    index_name=index_name,
                    result_count=len(results),
                )
                return results
        except Exception as e:
            error_msg = str(e)
            # 检查是否是索引不存在的错误
            if "no such vector schema index" in error_msg.lower() and auto_create_index:
                logger.warning(
                    "vector_index.query.index_not_found",
                    message=f"向量索引不存在，尝试自动创建: {index_name}",
                    index_name=index_name,
                )
                # 尝试自动创建索引
                try:
                    # 根据索引名找到对应的配置
                    index_config = None
                    for key, config in self.INDEX_CONFIG.items():
                        if config["index_name"] == index_name:
                            index_config = config
                            break
                    
                    if index_config:
                        async with driver.session() as session:
                            created = await self._create_single_index(session, index_config)
                            if created:
                                logger.info(
                                    "vector_index.query.auto_created",
                                    message=f"向量索引自动创建成功: {index_name}",
                                    index_name=index_name,
                                )
                                # 重新尝试查询
                                return await self.query_similar(
                                    index_name, query_vector, limit, similarity_threshold, auto_create_index=False
                                )
                except Exception as create_error:
                    logger.error(
                        "vector_index.query.auto_create_failed",
                        message=f"自动创建向量索引失败: {index_name}",
                        error=str(create_error),
                        exc_info=True,
                    )
            
            logger.error(
                "vector_index.query.error",
                message=f"向量查询失败: {index_name}",
                error=error_msg,
                exc_info=True,
            )
            return []
    
    async def query_similar_functions(
        self,
        query_vector: List[float],
        workspace_root: Optional[str] = None,
        limit: int = 10,
        similarity_threshold: float = 0.7,
    ) -> List[Dict[str, Any]]:
        """
        查询相似函数
        
        Args:
            query_vector: 查询向量
            workspace_root: 工作区根目录（可选，用于过滤）
            limit: 返回结果数量限制
            similarity_threshold: 相似度阈值
            
        Returns:
            相似函数列表
        """
        index_config = self.INDEX_CONFIG["function_embedding"]
        index_name = index_config["index_name"]
        
        results = await self.query_similar(
            index_name, query_vector, limit, similarity_threshold
        )
        
        # 如果指定了工作区，过滤结果
        if workspace_root:
            filtered_results = []
            for result in results:
                props = result.get("properties", {})
                file_path = props.get("file_path", "")
                if workspace_root in file_path:
                    filtered_results.append(result)
            return filtered_results
        
        return results
    
    async def query_similar_classes(
        self,
        query_vector: List[float],
        workspace_root: Optional[str] = None,
        limit: int = 10,
        similarity_threshold: float = 0.7,
    ) -> List[Dict[str, Any]]:
        """
        查询相似类
        
        Args:
            query_vector: 查询向量
            workspace_root: 工作区根目录（可选，用于过滤）
            limit: 返回结果数量限制
            similarity_threshold: 相似度阈值
            
        Returns:
            相似类列表
        """
        index_config = self.INDEX_CONFIG["class_embedding"]
        index_name = index_config["index_name"]
        
        results = await self.query_similar(
            index_name, query_vector, limit, similarity_threshold
        )
        
        # 如果指定了工作区，过滤结果
        if workspace_root:
            filtered_results = []
            for result in results:
                props = result.get("properties", {})
                file_path = props.get("file_path", "")
                if workspace_root in file_path:
                    filtered_results.append(result)
            return filtered_results
        
        return results
    
    async def query_similar_files(
        self,
        query_vector: List[float],
        workspace_root: Optional[str] = None,
        limit: int = 10,
        similarity_threshold: float = 0.7,
    ) -> List[Dict[str, Any]]:
        """
        查询相似文件
        
        Args:
            query_vector: 查询向量
            workspace_root: 工作区根目录（可选，用于过滤）
            limit: 返回结果数量限制
            similarity_threshold: 相似度阈值
            
        Returns:
            相似文件列表
        """
        index_config = self.INDEX_CONFIG["file_embedding"]
        index_name = index_config["index_name"]
        
        results = await self.query_similar(
            index_name, query_vector, limit, similarity_threshold
        )
        
        # 如果指定了工作区，过滤结果
        if workspace_root:
            filtered_results = []
            for result in results:
                props = result.get("properties", {})
                file_path = props.get("path", "") or props.get("file_path", "")
                if workspace_root in file_path:
                    filtered_results.append(result)
            return filtered_results
        
        return results
    
    async def query_similar_with_relationships(
        self,
        query_vector: List[float],
        workspace_root: Optional[str] = None,
        limit: int = 10,
        similarity_threshold: float = 0.7,
        include_relationships: bool = True,
    ) -> List[Dict[str, Any]]:
        """
        查询相似代码并包含图关系（混合查询：向量搜索 + 图关系查询）
        
        Args:
            query_vector: 查询向量
            workspace_root: 工作区根目录（可选，用于过滤）
            limit: 返回结果数量限制
            similarity_threshold: 相似度阈值
            include_relationships: 是否包含调用关系
            
        Returns:
            相似代码列表（包含图关系信息）
        """
        manager = get_connection_manager()
        
        if manager._provider != "neo4j":
            logger.warning(
                "vector_index.query.relationships.unsupported_provider",
                message="混合查询仅支持 Neo4j",
                provider=manager._provider,
            )
            return await self.query_similar_functions(query_vector, workspace_root, limit, similarity_threshold)
        
        driver = manager.get_driver()
        if not driver:
            logger.error("vector_index.query.relationships.no_driver", message="Neo4j 驱动不可用")
            return []
        
        index_config = self.INDEX_CONFIG["function_embedding"]
        index_name = index_config["index_name"]
        
        # 混合查询：向量搜索 + 图关系查询
        query = f"""
        CALL db.index.vector.queryNodes($index_name, $limit, $query_vector)
        YIELD node, score
        WHERE score >= $similarity_threshold
        """
        
        if workspace_root:
            query += " AND node.file_path CONTAINS $workspace_root"
        
        query += """
        WITH node, score
        """
        
        if include_relationships:
            # 查询调用关系
            query += """
            OPTIONAL MATCH (node)-[:CALLS]->(called:Function)
            OPTIONAL MATCH (caller:Function)-[:CALLS]->(node)
            WITH node, score, 
                 collect(DISTINCT called.name) as calls,
                 collect(DISTINCT caller.name) as called_by
            """
        else:
            query += """
            WITH node, score
            """
        
        query += """
        RETURN node, score
        """
        
        if include_relationships:
            query += ", calls, called_by"
        
        query += """
        ORDER BY score DESC
        LIMIT $limit
        """
        
        try:
            async with driver.session() as session:
                params = {
                    "index_name": index_name,
                    "limit": limit,
                    "query_vector": query_vector,
                    "similarity_threshold": similarity_threshold,
                }
                if workspace_root:
                    params["workspace_root"] = workspace_root
                
                result = await session.run(query, **params)
                
                results = []
                async for record in result:
                    node = record["node"]
                    score = record["score"]
                    
                    # 提取节点属性
                    node_props = dict(node.items())
                    result_item = {
                        "node_id": node.element_id,
                        "labels": list(node.labels),
                        "properties": node_props,
                        "similarity_score": float(score),
                    }
                    
                    # 添加关系信息
                    if include_relationships:
                        result_item["calls"] = record.get("calls", [])
                        result_item["called_by"] = record.get("called_by", [])
                    
                    results.append(result_item)
                
                logger.debug(
                    "vector_index.query.relationships.success",
                    message="混合查询成功",
                    index_name=index_name,
                    result_count=len(results),
                )
                return results
        except Exception as e:
            logger.error(
                "vector_index.query.relationships.error",
                message=f"混合查询失败: {index_name}",
                error=str(e),
                exc_info=True,
            )
            return []


# 全局向量索引管理器实例
_vector_index: Optional[Neo4jVectorIndex] = None


def get_vector_index() -> Neo4jVectorIndex:
    """获取向量索引管理器实例（单例）"""
    global _vector_index
    if _vector_index is None:
        _vector_index = Neo4jVectorIndex()
    return _vector_index

