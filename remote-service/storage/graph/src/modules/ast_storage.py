"""
AST 数据存储
将 AST 数据存储到图数据库
"""

import json
from typing import Any, Dict, List, Optional

from backend.src.logger import get_logger

from .connection import get_connection_manager
from .embedding import get_embedding_generator

logger = get_logger(__name__)


class ASTStorage:
    """AST 数据存储"""
    
    async def store_ast_data(self, ast_data: Dict[str, Any]) -> int:
        """
        存储 AST 数据到图数据库
        
        Args:
            ast_data: AST 数据字典
            
        Returns:
            存储的文件数
        """
        try:
            manager = get_connection_manager()
            provider = manager._provider
            
            if provider == "neo4j":
                return await self._store_neo4j_ast(ast_data)
            elif provider == "arangodb":
                return await self._store_arango_ast(ast_data)
            else:
                logger.warning("ast.storage.unsupported_provider", provider=provider)
                return 0
        except Exception as e:
            logger.error("ast.storage.error", message=str(e), exc_info=True)
            return 0
    
    async def _store_neo4j_ast(self, ast_data: Dict[str, Any]) -> int:
        """在 Neo4j 中存储 AST 数据"""
        try:
            workspace_root = ast_data.get("workspace_root")
            files = ast_data.get("files", [])
            
            logger.info(
                "ast.storage.neo4j.store.start",
                message="开始存储 AST 数据到 Neo4j",
                workspace_root=workspace_root,
                total_files=len(files),
            )
            
            manager = get_connection_manager()
            driver = manager.get_driver()
            
            if not driver:
                logger.debug("ast.storage.neo4j.connecting", message="连接 Neo4j 数据库")
                await manager.connect()
                driver = manager.get_driver()
                if not driver:
                    logger.error("ast.storage.neo4j.no_driver", message="Neo4j 驱动不可用")
                    return 0
            
            stored_count = 0
            
            async with driver.session() as session:
                for idx, file_data in enumerate(files, 1):
                    try:
                        file_path = file_data.get("file_path")
                        relative_path = file_data.get("relative_path", file_path)
                        ast_tree = file_data.get("ast", {})
                        relationships = file_data.get("relationships", {})
                        
                        logger.debug(
                            "ast.storage.neo4j.store.file.start",
                            message="开始存储文件 AST",
                            index=idx,
                            total=len(files),
                            file_path=file_path,
                        )
                        
                        # 确定文件类型（代码文件或非代码文件）
                        file_metadata = ast_tree.get("metadata", {})
                        file_type = file_metadata.get("file_type") if file_metadata else None
                        is_code_file = file_type is None  # 如果没有 file_type，说明是代码文件
                        
                        # 创建文件节点
                        file_query = """
                        MERGE (f:File {path: $file_path, workspace: $workspace_root})
                        SET f.relative_path = $relative_path,
                            f.file_type = $file_type,
                            f.is_code_file = $is_code_file,
                            f.updated_at = timestamp()
                        RETURN f
                        """
                        await session.run(
                            file_query,
                            file_path=file_path,
                            workspace_root=workspace_root,
                            relative_path=relative_path,
                            file_type=file_type or "code",
                            is_code_file=is_code_file,
                        )
                        logger.debug("ast.storage.neo4j.store.file.node_created", message="文件节点已创建", file_path=file_path, file_type=file_type or "code")
                        
                        # 存储 AST 节点和关系（非代码文件可能只有文件节点，没有子节点）
                        if is_code_file or ast_tree.get("children"):
                            node_count = await self._store_ast_nodes_neo4j(session, file_path, ast_tree, relationships)
                        else:
                            # 非代码文件：只存储文件节点，不存储子节点
                            node_count = 1
                            logger.debug("ast.storage.neo4j.store.file.non_code", message="非代码文件，仅存储文件节点", file_path=file_path, file_type=file_type)
                        
                        stored_count += 1
                        logger.debug(
                            "ast.storage.neo4j.store.file.success",
                            message="文件 AST 存储成功",
                            file_path=file_path,
                            node_count=node_count,
                        )
                    except Exception as e:
                        logger.warning(
                            "ast.storage.neo4j.store.file.error",
                            message="存储文件 AST 失败",
                            file_path=file_data.get("file_path"),
                            error=str(e),
                            exc_info=True,
                        )
                        continue
            
            logger.info(
                "ast.storage.neo4j.store.completed",
                message="AST 数据已存储到 Neo4j",
                workspace_root=workspace_root,
                total_files=len(files),
                stored_count=stored_count,
                failed_count=len(files) - stored_count,
            )
            return stored_count
            
        except Exception as e:
            logger.error("ast.storage.neo4j.error", message=str(e), exc_info=True)
            return 0
    
    async def _store_ast_nodes_neo4j(self, session, file_path: str, ast_node: Dict[str, Any], relationships: Dict[str, List[Dict[str, Any]]]) -> int:
        """在 Neo4j 中存储 AST 节点，返回节点数量"""
        node_type = ast_node.get("node_type", "Node")
        node_name = ast_node.get("name", "")
        node_id = f"{file_path}::{node_type}::{node_name}::{ast_node.get('start_line', 0)}"
        
        # 将 metadata 字典序列化为 JSON 字符串（Neo4j 不支持 Map 类型属性）
        metadata = ast_node.get("metadata", {})
        metadata_json = json.dumps(metadata, ensure_ascii=False) if metadata else None
        
        # 为 Function、Class、File 节点生成向量嵌入
        embedding = None
        if node_type in ["Function", "Class", "File"]:
            try:
                embedding_generator = get_embedding_generator()
                # 生成嵌入文本：节点名称 + 签名/类型信息
                embedding_text = self._generate_embedding_text(ast_node, node_type)
                embedding = await embedding_generator.generate_embedding(embedding_text)
                logger.debug(
                    "ast.storage.neo4j.embedding.generated",
                    message="生成向量嵌入",
                    node_type=node_type,
                    node_name=node_name,
                    embedding_dimensions=len(embedding) if embedding else 0,
                )
            except Exception as e:
                logger.warning(
                    "ast.storage.neo4j.embedding.error",
                    message=f"生成向量嵌入失败: {str(e)}",
                    node_type=node_type,
                    node_name=node_name,
                )
        
        # 提取代码块内容（如果存在）
        code_content = metadata.get("code_content")
        code_content_str = code_content if code_content else None
        
        # 创建节点（如果有关键节点类型，添加 embedding 和 code_content 属性）
        if embedding and node_type in ["Function", "Class", "File"]:
            if code_content_str:
                # 同时存储代码块内容和向量嵌入
                node_query = f"""
                MERGE (n:{node_type} {{id: $node_id}})
                SET n.name = $node_name,
                    n.file_path = $file_path,
                    n.start_line = $start_line,
                    n.end_line = $end_line,
                    n.metadata = $metadata_json,
                    n.code_content = $code_content,
                    n.embedding = $embedding
                """
                await session.run(
                    node_query,
                    node_id=node_id,
                    node_name=node_name,
                    file_path=file_path,
                    start_line=ast_node.get("start_line", 0),
                    end_line=ast_node.get("end_line", 0),
                    metadata_json=metadata_json,
                    code_content=code_content_str,
                    embedding=embedding,
                )
            else:
                # 只存储向量嵌入
                node_query = f"""
                MERGE (n:{node_type} {{id: $node_id}})
                SET n.name = $node_name,
                    n.file_path = $file_path,
                    n.start_line = $start_line,
                    n.end_line = $end_line,
                    n.metadata = $metadata_json,
                    n.embedding = $embedding
                """
                await session.run(
                    node_query,
                    node_id=node_id,
                    node_name=node_name,
                    file_path=file_path,
                    start_line=ast_node.get("start_line", 0),
                    end_line=ast_node.get("end_line", 0),
                    metadata_json=metadata_json,
                    embedding=embedding,
                )
        elif code_content_str and node_type in ["Function", "Class"]:
            # 存储代码块内容但不生成向量（向后兼容）
            node_query = f"""
            MERGE (n:{node_type} {{id: $node_id}})
            SET n.name = $node_name,
                n.file_path = $file_path,
                n.start_line = $start_line,
                n.end_line = $end_line,
                n.metadata = $metadata_json,
                n.code_content = $code_content
            """
            await session.run(
                node_query,
                node_id=node_id,
                node_name=node_name,
                file_path=file_path,
                start_line=ast_node.get("start_line", 0),
                end_line=ast_node.get("end_line", 0),
                metadata_json=metadata_json,
                code_content=code_content_str,
            )
        else:
            # 标准节点存储
            node_query = f"""
            MERGE (n:{node_type} {{id: $node_id}})
            SET n.name = $node_name,
                n.file_path = $file_path,
                n.start_line = $start_line,
                n.end_line = $end_line,
                n.metadata = $metadata_json
            """
            await session.run(
                node_query,
                node_id=node_id,
                node_name=node_name,
                file_path=file_path,
                start_line=ast_node.get("start_line", 0),
                end_line=ast_node.get("end_line", 0),
                metadata_json=metadata_json,
            )
        
        # 创建文件到节点的关系
        file_node_query = """
        MATCH (f:File {path: $file_path})
        MATCH (n {id: $node_id})
        MERGE (f)-[:CONTAINS]->(n)
        """
        await session.run(file_node_query, file_path=file_path, node_id=node_id)
        
        node_count = 1  # 当前节点
        
        # 递归处理子节点
        for child in ast_node.get("children", []):
            child_count = await self._store_ast_nodes_neo4j(session, file_path, child, relationships)
            node_count += child_count
            
            # 创建父子关系
            child_id = f"{file_path}::{child.get('node_type', 'Node')}::{child.get('name', '')}::{child.get('start_line', 0)}"
            parent_child_query = """
            MATCH (parent {id: $parent_id})
            MATCH (child {id: $child_id})
            MERGE (parent)-[:CONTAINS]->(child)
            """
            await session.run(parent_child_query, parent_id=node_id, child_id=child_id)
        
        # 存储关系
        rel_count = await self._store_relationships_neo4j(session, file_path, relationships)
        
        if rel_count > 0:
            logger.debug(
                "ast.storage.neo4j.store.relationships",
                message="关系已存储",
                file_path=file_path,
                relationship_count=rel_count,
                relationship_types=[rel_type for rel_type, rel_list in relationships.items() if rel_list],
            )
        
        return node_count
    
    def _generate_embedding_text(self, ast_node: Dict[str, Any], node_type: str) -> str:
        """
        生成用于向量嵌入的文本
        
        优先使用代码块内容，如果没有则使用名称和签名
        
        Args:
            ast_node: AST 节点
            node_type: 节点类型
            
        Returns:
            嵌入文本
        """
        node_name = ast_node.get("name", "")
        metadata = ast_node.get("metadata", {})
        
        # 优先使用代码块内容（如果存在）
        code_content = metadata.get("code_content")
        if code_content and code_content.strip():
            # 使用代码块内容，限制长度（避免超出嵌入模型限制）
            max_length = 8000  # OpenAI text-embedding-3-small 支持最多 8191 tokens
            if len(code_content) > max_length:
                # 如果代码块太长，截取前部分并添加摘要
                truncated = code_content[:max_length]
                return f"{node_name}\n{truncated}...[代码已截断]"
            return f"{node_name}\n{code_content}"
        
        # 如果没有代码块内容，使用名称和签名（向后兼容）
        if node_type == "Function":
            # 函数：名称 + 参数 + 返回类型
            params = metadata.get("parameters", [])
            return_type = metadata.get("return_type", "")
            params_str = ", ".join([p.get("name", "") if isinstance(p, dict) else str(p) for p in params])
            return f"function {node_name}({params_str}) -> {return_type}"
        elif node_type == "Class":
            # 类：名称 + 基类
            bases = metadata.get("bases", [])
            bases_str = ", ".join(bases) if bases else ""
            return f"class {node_name}" + (f"({bases_str})" if bases_str else "")
        elif node_type == "File":
            # 文件：路径 + 文件类型
            file_type = metadata.get("file_type", "code")
            return f"file {node_name} type {file_type}"
        else:
            return node_name
    
    async def _store_relationships_neo4j(self, session, file_path: str, relationships: Dict[str, List[Dict[str, Any]]]) -> int:
        """在 Neo4j 中存储关系，返回关系数量"""
        total_rels = 0
        rel_type_counts = {}
        
        for rel_type, rel_list in relationships.items():
            if not rel_list:
                continue
                
            rel_type_count = 0
            for rel in rel_list:
                from_node = rel.get("from", {})
                to_node = rel.get("to", {})
                
                from_id = f"{file_path}::{from_node.get('type', 'Node')}::{from_node.get('name', '')}::{from_node.get('line', 0)}"
                to_id = f"{file_path}::{to_node.get('type', 'Node')}::{to_node.get('name', '')}::{to_node.get('line', 0)}"
                
                # 创建关系
                try:
                    rel_query = f"""
                    MATCH (from {{id: $from_id}})
                    MATCH (to {{id: $to_id}})
                    MERGE (from)-[:{rel_type}]->(to)
                    """
                    await session.run(rel_query, from_id=from_id, to_id=to_id)
                    total_rels += 1
                    rel_type_count += 1
                except Exception as e:
                    logger.warning(
                        "ast.storage.neo4j.store.relationship.error",
                        message="存储关系失败",
                        file_path=file_path,
                        rel_type=rel_type,
                        from_id=from_id,
                        to_id=to_id,
                        error=str(e),
                    )
            
            if rel_type_count > 0:
                rel_type_counts[rel_type] = rel_type_count
        
        if total_rels > 0:
            logger.debug(
                "ast.storage.neo4j.store.relationships.summary",
                message="关系存储完成",
                file_path=file_path,
                total_relationships=total_rels,
                relationship_types=rel_type_counts,
            )
        
        return total_rels
    
    
    async def _store_arango_ast(self, ast_data: Dict[str, Any]) -> int:
        """在 ArangoDB 中存储 AST 数据"""
        try:
            workspace_root = ast_data.get("workspace_root")
            files = ast_data.get("files", [])
            
            logger.info(
                "ast.storage.arango.store.start",
                message="开始存储 AST 数据到 ArangoDB",
                workspace_root=workspace_root,
                total_files=len(files),
            )
            
            manager = get_connection_manager()
            client = manager.get_driver()
            
            if not client:
                logger.debug("ast.storage.arango.connecting", message="连接 ArangoDB 数据库")
                await manager.connect()
                client = manager.get_driver()
                if not client:
                    logger.error("ast.storage.arango.no_client", message="ArangoDB 客户端不可用")
                    return 0
            
            stored_count = 0
            
            # 确保集合存在
            logger.debug("ast.storage.arango.ensuring_collections", message="确保集合存在")
            if not client.has_collection("files"):
                client.create_collection("files")
            if not client.has_collection("ast_nodes"):
                client.create_collection("ast_nodes")
            if not client.has_collection("contains"):
                client.create_collection("contains", edge=True)
            if not client.has_collection("calls"):
                client.create_collection("calls", edge=True)
            if not client.has_collection("depends_on"):
                client.create_collection("depends_on", edge=True)
            
            for idx, file_data in enumerate(files, 1):
                try:
                    file_path = file_data.get("file_path")
                    relative_path = file_data.get("relative_path", file_path)
                    ast_tree = file_data.get("ast", {})
                    relationships = file_data.get("relationships", {})
                    
                    logger.debug(
                        "ast.storage.arango.store.file.start",
                        message="开始存储文件 AST",
                        index=idx,
                        total=len(files),
                        file_path=file_path,
                    )
                    
                    # 存储文件节点
                    file_key = f"{workspace_root}::{file_path}"
                    file_doc = {
                        "_key": file_key,
                        "path": file_path,
                        "relative_path": relative_path,
                        "workspace_root": workspace_root,
                    }
                    client.collection("files").insert(file_doc, overwrite=True)
                    logger.debug("ast.storage.arango.store.file.node_created", message="文件节点已创建", file_path=file_path)
                    
                    # 存储 AST 节点和关系
                    node_count = await self._store_ast_nodes_arango(client, file_key, ast_tree, relationships)
                    
                    stored_count += 1
                    logger.debug(
                        "ast.storage.arango.store.file.success",
                        message="文件 AST 存储成功",
                        file_path=file_path,
                        node_count=node_count,
                    )
                except Exception as e:
                    logger.warning(
                        "ast.storage.arango.store.file.error",
                        message="存储文件 AST 失败",
                        file_path=file_data.get("file_path"),
                        error=str(e),
                        exc_info=True,
                    )
                    continue
            
            logger.info(
                "ast.storage.arango.store.completed",
                message="AST 数据已存储到 ArangoDB",
                workspace_root=workspace_root,
                total_files=len(files),
                stored_count=stored_count,
                failed_count=len(files) - stored_count,
            )
            return stored_count
            
        except Exception as e:
            logger.error("ast.storage.arango.error", message=str(e), exc_info=True)
            return 0
    
    async def _store_ast_nodes_arango(self, client, file_key: str, ast_node: Dict[str, Any], relationships: Dict[str, List[Dict[str, Any]]]) -> int:
        """在 ArangoDB 中存储 AST 节点，返回节点数量"""
        node_type = ast_node.get("node_type", "Node")
        node_name = ast_node.get("name", "")
        node_key = f"{file_key}::{node_type}::{node_name}::{ast_node.get('start_line', 0)}"
        
        # 创建节点
        node_doc = {
            "_key": node_key,
            "type": node_type,
            "name": node_name,
            "file_key": file_key,
            "start_line": ast_node.get("start_line", 0),
            "end_line": ast_node.get("end_line", 0),
            "metadata": ast_node.get("metadata", {}),
        }
        client.collection("ast_nodes").insert(node_doc, overwrite=True)
        
        # 创建文件到节点的关系
        client.collection("contains").insert(
            {
                "_from": f"files/{file_key}",
                "_to": f"ast_nodes/{node_key}",
            },
            overwrite=True,
        )
        
        node_count = 1  # 当前节点
        
        # 递归处理子节点
        for child in ast_node.get("children", []):
            child_count = await self._store_ast_nodes_arango(client, file_key, child, relationships)
            node_count += child_count
            
            # 创建父子关系
            child_key = f"{file_key}::{child.get('node_type', 'Node')}::{child.get('name', '')}::{child.get('start_line', 0)}"
            client.collection("contains").insert(
                {
                    "_from": f"ast_nodes/{node_key}",
                    "_to": f"ast_nodes/{child_key}",
                },
                overwrite=True,
            )
        
        # 存储关系
        await self._store_relationships_arango(client, file_key, relationships)
        
        return node_count
    
    async def _store_relationships_arango(self, client, file_key: str, relationships: Dict[str, List[Dict[str, Any]]]) -> int:
        """在 ArangoDB 中存储关系，返回关系数量"""
        total_rels = 0
        for rel_type, rel_list in relationships.items():
            collection_name = rel_type.lower()
            if not client.has_collection(collection_name):
                client.create_collection(collection_name, edge=True)
            
            for rel in rel_list:
                from_node = rel.get("from", {})
                to_node = rel.get("to", {})
                
                from_key = f"{file_key}::{from_node.get('type', 'Node')}::{from_node.get('name', '')}::{from_node.get('line', 0)}"
                to_key = f"{file_key}::{to_node.get('type', 'Node')}::{to_node.get('name', '')}::{to_node.get('line', 0)}"
                
                # 创建关系
                client.collection(collection_name).insert(
                    {
                        "_from": f"ast_nodes/{from_key}",
                        "_to": f"ast_nodes/{to_key}",
                    },
                    overwrite=True,
                )
                total_rels += 1
        
        return total_rels
    
    async def delete_file_ast(self, file_path: str, workspace_root: str) -> bool:
        """
        删除文件的 AST 数据
        
        Args:
            file_path: 文件路径
            workspace_root: 工作区根目录
            
        Returns:
            是否删除成功
        """
        try:
            manager = get_connection_manager()
            provider = manager._provider
            
            if provider == "neo4j":
                return await self._delete_neo4j_file_ast(file_path, workspace_root)
            elif provider == "arangodb":
                return await self._delete_arango_file_ast(file_path, workspace_root)
            else:
                logger.warning("ast.storage.delete.unsupported_provider", provider=provider)
                return False
        except Exception as e:
            logger.error("ast.storage.delete.error", message=str(e), exc_info=True)
            return False
    
    async def _delete_neo4j_file_ast(self, file_path: str, workspace_root: str) -> bool:
        """在 Neo4j 中删除文件的 AST 数据"""
        try:
            logger.info(
                "ast.storage.delete.neo4j.start",
                message="开始删除文件 AST 数据（Neo4j）",
                file_path=file_path,
                workspace_root=workspace_root,
            )
            
            manager = get_connection_manager()
            driver = manager.get_driver()
            
            if not driver:
                logger.debug("ast.storage.delete.neo4j.connecting", message="连接 Neo4j 数据库")
                await manager.connect()
                driver = manager.get_driver()
                if not driver:
                    logger.error("ast.storage.delete.neo4j.no_driver", message="Neo4j 驱动不可用")
                    return False
            
            async with driver.session() as session:
                # 先查询要删除的节点数量
                count_query = """
                MATCH (f:File {path: $file_path, workspace: $workspace_root})
                OPTIONAL MATCH (f)-[:CONTAINS]->(n)
                RETURN count(f) as file_count, count(n) as node_count
                """
                count_result = await session.run(
                    count_query,
                    file_path=file_path,
                    workspace_root=workspace_root,
                )
                count_record = await count_result.single()
                file_count = count_record["file_count"] if count_record else 0
                node_count = count_record["node_count"] if count_record else 0
                
                logger.debug(
                    "ast.storage.delete.neo4j.count",
                    message="查询到要删除的节点",
                    file_path=file_path,
                    file_count=file_count,
                    node_count=node_count,
                )
                
                # 删除文件节点及其所有 AST 节点和关系
                delete_query = """
                MATCH (f:File {path: $file_path, workspace: $workspace_root})
                OPTIONAL MATCH (f)-[:CONTAINS]->(n)
                OPTIONAL MATCH (n)-[r]-()
                DELETE f, n, r
                RETURN count(f) as deleted_count
                """
                
                result = await session.run(
                    delete_query,
                    file_path=file_path,
                    workspace_root=workspace_root,
                )
                record = await result.single()
                
                deleted_count = record["deleted_count"] if record else 0
                
                logger.info(
                    "ast.storage.delete.neo4j.completed",
                    message="文件 AST 数据已删除（Neo4j）",
                    file_path=file_path,
                    workspace_root=workspace_root,
                    file_count=file_count,
                    node_count=node_count,
                    deleted_count=deleted_count,
                )
                return True
                
        except Exception as e:
            logger.error("ast.storage.delete.neo4j.error", message=str(e), exc_info=True)
            return False
    
    async def _delete_arango_file_ast(self, file_path: str, workspace_root: str) -> bool:
        """在 ArangoDB 中删除文件的 AST 数据"""
        try:
            manager = get_connection_manager()
            client = manager.get_driver()
            
            if not client:
                await manager.connect()
                client = manager.get_driver()
                if not client:
                    logger.error("ast.storage.delete.arango.no_client", message="ArangoDB 客户端不可用")
                    return False
            
            file_key = f"{workspace_root}::{file_path}"
            
            # 查询所有相关的 AST 节点
            query = f"""
            FOR node IN ast_nodes
                FILTER node.file_key == '{file_key}'
                RETURN node._key
            """
            cursor = client.aql.execute(query)
            node_keys = [doc for doc in cursor]
            
            # 删除所有关系
            for node_key in node_keys:
                # 删除所有出边
                delete_out_query = f"""
                FOR edge IN calls, depends_on, contains
                    FILTER edge._from == 'ast_nodes/{node_key}' OR edge._to == 'ast_nodes/{node_key}'
                    REMOVE edge IN calls
                    REMOVE edge IN depends_on
                    REMOVE edge IN contains
                """
                client.aql.execute(delete_out_query)
            
            # 删除所有 AST 节点
            for node_key in node_keys:
                client.collection("ast_nodes").delete(node_key)
            
            # 删除文件节点
            if client.has_collection("files"):
                client.collection("files").delete(file_key)
            
            logger.info(
                "ast.storage.delete.arango.deleted",
                message="文件 AST 数据已删除",
                file_path=file_path,
                deleted_nodes=len(node_keys),
            )
            return True
            
        except Exception as e:
            logger.error("ast.storage.delete.arango.error", message=str(e), exc_info=True)
            return False

