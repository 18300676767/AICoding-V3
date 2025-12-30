"""
项目信息存储
将项目信息存储到图数据库
"""

import json
from typing import Any, Dict, Optional

from backend.src.logger import get_logger

from .connection import get_connection_manager

logger = get_logger(__name__)


class ProjectStorage:
    """项目信息存储"""
    
    async def store_project_info(self, project_info: Dict[str, Any]) -> bool:
        """
        存储项目信息到图数据库
        
        Args:
            project_info: 项目信息字典
            
        Returns:
            是否存储成功
        """
        try:
            manager = get_connection_manager()
            provider = manager._provider
            
            if provider == "neo4j":
                return await self._store_neo4j_project(project_info)
            elif provider == "arangodb":
                return await self._store_arango_project(project_info)
            else:
                logger.warning("project.storage.unsupported_provider", provider=provider)
                return False
        except Exception as e:
            logger.error("project.storage.error", message=str(e), exc_info=True)
            return False
    
    async def _store_neo4j_project(self, project_info: Dict[str, Any]) -> bool:
        """在 Neo4j 中存储项目信息"""
        try:
            manager = get_connection_manager()
            driver = manager.get_driver()
            
            if not driver:
                # 尝试连接
                try:
                    await manager.connect()
                    driver = manager.get_driver()
                except Exception as conn_e:
                    # Neo4j 是可选的，连接失败时记录警告而不是错误
                    logger.warning(
                        "project.storage.neo4j.connection_failed",
                        message=f"Neo4j 连接失败（可选服务）: {str(conn_e)}",
                    )
                    return False
                if not driver:
                    logger.warning("project.storage.neo4j.no_driver", message="Neo4j 驱动不可用（可选服务）")
                    return False
            
            project_id = project_info.get("project_id")
            workspace_root = project_info.get("workspace_root")
            project_type = project_info.get("project_type")
            tech_stack = project_info.get("tech_stack", [])
            dependencies = project_info.get("dependencies", [])
            statistics = project_info.get("statistics", {})
            
            # 将 statistics 字典序列化为 JSON 字符串（Neo4j 不支持 Map 类型属性）
            statistics_json = json.dumps(statistics, ensure_ascii=False) if statistics else None
            
            # 创建项目节点
            query = """
            MERGE (p:Project {project_id: $project_id})
            SET p.workspace_root = $workspace_root,
                p.project_type = $project_type,
                p.tech_stack = $tech_stack,
                p.dependencies = $dependencies,
                p.statistics = $statistics_json,
                p.updated_at = timestamp()
            RETURN p
            """
            
            async with driver.session() as session:
                result = await session.run(
                    query,
                    project_id=project_id,
                    workspace_root=workspace_root,
                    project_type=project_type,
                    tech_stack=tech_stack,
                    dependencies=dependencies,
                    statistics_json=statistics_json,
                )
                record = await result.single()
                
                if record:
                    # 创建技术栈节点和关系
                    for tech in tech_stack:
                        tech_query = """
                        MATCH (p:Project {project_id: $project_id})
                        MERGE (t:Technology {name: $tech})
                        MERGE (p)-[:USES]->(t)
                        """
                        await session.run(tech_query, project_id=project_id, tech=tech)
                    
                    # 创建依赖节点和关系
                    for dep in dependencies:
                        dep_query = """
                        MATCH (p:Project {project_id: $project_id})
                        MERGE (d:Dependency {name: $dep})
                        MERGE (p)-[:DEPENDS_ON]->(d)
                        """
                        await session.run(dep_query, project_id=project_id, dep=dep)
                    
                    logger.info(
                        "project.storage.neo4j.stored",
                        message="项目信息已存储到 Neo4j",
                        project_id=project_id,
                    )
                    return True
                else:
                    logger.warning("project.storage.neo4j.no_record", project_id=project_id)
                    return False
                    
        except Exception as e:
            # Neo4j 是可选的，存储失败时记录警告而不是错误
            logger.warning(
                "project.storage.neo4j.error",
                message=f"Neo4j 存储失败（可选服务）: {str(e)}",
            )
            return False
    
    async def _store_arango_project(self, project_info: Dict[str, Any]) -> bool:
        """在 ArangoDB 中存储项目信息"""
        try:
            manager = get_connection_manager()
            client = manager.get_driver()
            
            if not client:
                await manager.connect()
                client = manager.get_driver()
                if not client:
                    logger.error("project.storage.arango.no_client", message="ArangoDB 客户端不可用")
                    return False
            
            project_id = project_info.get("project_id")
            
            # 确保集合存在
            if not client.has_collection("projects"):
                client.create_collection("projects")
            if not client.has_collection("technologies"):
                client.create_collection("technologies")
            if not client.has_collection("dependencies"):
                client.create_collection("dependencies")
            if not client.has_collection("uses"):
                client.create_collection("uses", edge=True)
            if not client.has_collection("depends_on"):
                client.create_collection("depends_on", edge=True)
            
            # 存储项目节点
            project_doc = {
                "_key": project_id,
                "workspace_root": project_info.get("workspace_root"),
                "project_type": project_info.get("project_type"),
                "tech_stack": project_info.get("tech_stack", []),
                "dependencies": project_info.get("dependencies", []),
                "statistics": project_info.get("statistics", {}),
            }
            client.collection("projects").insert(project_doc, overwrite=True)
            
            # 创建技术栈关系
            for tech in project_info.get("tech_stack", []):
                tech_doc = {"_key": tech, "name": tech}
                client.collection("technologies").insert(tech_doc, overwrite=True)
                client.collection("uses").insert(
                    {
                        "_from": f"projects/{project_id}",
                        "_to": f"technologies/{tech}",
                    },
                    overwrite=True,
                )
            
            # 创建依赖关系
            for dep in project_info.get("dependencies", []):
                dep_doc = {"_key": dep, "name": dep}
                client.collection("dependencies").insert(dep_doc, overwrite=True)
                client.collection("depends_on").insert(
                    {
                        "_from": f"projects/{project_id}",
                        "_to": f"dependencies/{dep}",
                    },
                    overwrite=True,
                )
            
            logger.info(
                "project.storage.arango.stored",
                message="项目信息已存储到 ArangoDB",
                project_id=project_id,
            )
            return True
            
        except Exception as e:
            logger.error("project.storage.arango.error", message=str(e), exc_info=True)
            return False
    
    async def get_project_info(self, project_id: str) -> Optional[Dict[str, Any]]:
        """
        从图数据库获取项目信息
        
        Args:
            project_id: 项目 ID
            
        Returns:
            项目信息，如果不存在则返回 None
        """
        try:
            manager = get_connection_manager()
            provider = manager._provider
            
            if provider == "neo4j":
                return await self._get_neo4j_project(project_id)
            elif provider == "arangodb":
                return await self._get_arango_project(project_id)
            else:
                return None
        except Exception as e:
            # 图数据库是可选的，查询失败时记录警告而不是错误
            logger.warning(
                "project.storage.get.error",
                message=f"图数据库查询失败（可选服务）: {str(e)}",
                project_id=project_id,
            )
            return None
    
    async def get_project_by_workspace(self, workspace_root: str) -> Optional[Dict[str, Any]]:
        """
        通过 workspace_root 查找项目信息
        
        Args:
            workspace_root: 工作区根目录
            
        Returns:
            项目信息，如果不存在则返回 None
        """
        try:
            manager = get_connection_manager()
            provider = manager._provider
            
            if provider == "neo4j":
                return await self._get_neo4j_project_by_workspace(workspace_root)
            elif provider == "arangodb":
                return await self._get_arango_project_by_workspace(workspace_root)
            else:
                return None
        except Exception as e:
            # 图数据库是可选的，查询失败时记录警告而不是错误
            logger.warning(
                "project.storage.get_by_workspace.error",
                message=f"图数据库查询失败（可选服务）: {str(e)}",
                workspace_root=workspace_root,
            )
            return None
    
    async def _get_neo4j_project_by_workspace(self, workspace_root: str) -> Optional[Dict[str, Any]]:
        """从 Neo4j 通过 workspace_root 获取项目信息"""
        try:
            manager = get_connection_manager()
            driver = manager.get_driver()
            
            if not driver:
                try:
                    await manager.connect()
                    driver = manager.get_driver()
                except Exception as conn_e:
                    # Neo4j 是可选的，连接失败时记录警告而不是错误
                    logger.warning(
                        "project.storage.neo4j.get_by_workspace.connection_failed",
                        message=f"Neo4j 连接失败（可选服务）: {str(conn_e)}",
                        workspace_root=workspace_root,
                    )
                    return None
                
                if not driver:
                    return None
            
            query = """
            MATCH (p:Project)
            WHERE toLower(p.workspace_root) = toLower($workspace_root)
            RETURN p
            ORDER BY p.updated_at DESC
            LIMIT 1
            """
            
            async with driver.session() as session:
                result = await session.run(query, workspace_root=workspace_root)
                record = await result.single()
                
                if not record:
                    return None
                
                project_node = record["p"]
                project_id = project_node.get("project_id")
                
                # 获取技术栈
                tech_query = """
                MATCH (p:Project {project_id: $project_id})-[:USES]->(t:Technology)
                RETURN collect(t.name) as tech_stack
                """
                tech_result = await session.run(tech_query, project_id=project_id)
                tech_record = await tech_result.single()
                tech_stack = tech_record["tech_stack"] if tech_record else []
                
                # 获取依赖
                dep_query = """
                MATCH (p:Project {project_id: $project_id})-[:DEPENDS_ON]->(d:Dependency)
                RETURN collect(d.name) as dependencies
                """
                dep_result = await session.run(dep_query, project_id=project_id)
                dep_record = await dep_result.single()
                dependencies = dep_record["dependencies"] if dep_record else []
                
                # 解析 statistics（如果是 JSON 字符串）
                statistics = project_node.get("statistics", {})
                if isinstance(statistics, str):
                    try:
                        statistics = json.loads(statistics)
                    except:
                        statistics = {}
                
                return {
                    "project_id": project_id,
                    "workspace_root": project_node.get("workspace_root"),
                    "project_type": project_node.get("project_type"),
                    "tech_stack": tech_stack,
                    "dependencies": dependencies,
                    "statistics": statistics,
                }
        except Exception as e:
            # Neo4j 是可选的，连接失败时记录警告而不是错误
            logger.warning(
                "project.storage.neo4j.get_by_workspace.error",
                message=f"Neo4j 查询失败（可选服务）: {str(e)}",
                workspace_root=workspace_root,
            )
            return None
    
    async def _get_arango_project_by_workspace(self, workspace_root: str) -> Optional[Dict[str, Any]]:
        """从 ArangoDB 通过 workspace_root 获取项目信息"""
        try:
            manager = get_connection_manager()
            client = manager.get_driver()
            
            if not client:
                await manager.connect()
                client = manager.get_driver()
                if not client:
                    return None
            
            # 查询项目
            query = """
            FOR p IN projects
            FILTER toLower(p.workspace_root) == toLower(@workspace_root)
            SORT p.updated_at DESC
            LIMIT 1
            RETURN p
            """
            cursor = client.aql.execute(query, bind_vars={"workspace_root": workspace_root})
            project_doc = cursor.next() if cursor else None
            
            if not project_doc:
                return None
            
            project_id = project_doc["_key"]
            
            # 查询技术栈
            tech_query = """
            FOR v IN 1..1 OUTBOUND @project_id uses
            RETURN v.name
            """
            tech_cursor = client.aql.execute(tech_query, bind_vars={"project_id": f"projects/{project_id}"})
            tech_stack = [tech["name"] for tech in tech_cursor]
            
            # 查询依赖
            dep_query = """
            FOR v IN 1..1 OUTBOUND @project_id depends_on
            RETURN v.name
            """
            dep_cursor = client.aql.execute(dep_query, bind_vars={"project_id": f"projects/{project_id}"})
            dependencies = [dep["name"] for dep in dep_cursor]
            
            return {
                "project_id": project_id,
                "workspace_root": project_doc.get("workspace_root"),
                "project_type": project_doc.get("project_type"),
                "tech_stack": tech_stack,
                "dependencies": dependencies,
                "statistics": project_doc.get("statistics", {}),
            }
        except Exception as e:
            logger.error("project.storage.arango.get_by_workspace.error", message=str(e), exc_info=True)
            return None
    
    async def _get_neo4j_project(self, project_id: str) -> Optional[Dict[str, Any]]:
        """从 Neo4j 获取项目信息"""
        try:
            manager = get_connection_manager()
            driver = manager.get_driver()
            
            if not driver:
                try:
                    await manager.connect()
                    driver = manager.get_driver()
                except Exception as conn_e:
                    # Neo4j 是可选的，连接失败时记录警告而不是错误
                    logger.warning(
                        "project.storage.neo4j.get.connection_failed",
                        message=f"Neo4j 连接失败（可选服务）: {str(conn_e)}",
                        project_id=project_id,
                    )
                    return None
                if not driver:
                    return None
            
            query = """
            MATCH (p:Project {project_id: $project_id})
            OPTIONAL MATCH (p)-[:USES]->(t:Technology)
            OPTIONAL MATCH (p)-[:DEPENDS_ON]->(d:Dependency)
            RETURN p, collect(DISTINCT t.name) as tech_stack, collect(DISTINCT d.name) as dependencies
            """
            
            async with driver.session() as session:
                result = await session.run(query, project_id=project_id)
                record = await result.single()
                
                if record:
                    project_node = record["p"]
                    
                    # 处理 statistics（可能是字符串或字典）
                    statistics = project_node.get("statistics", {})
                    if isinstance(statistics, str):
                        try:
                            import json
                            statistics = json.loads(statistics)
                        except (json.JSONDecodeError, TypeError):
                            statistics = {}
                    elif statistics is None:
                        statistics = {}
                    
                    return {
                        "project_id": project_node.get("project_id"),
                        "workspace_root": project_node.get("workspace_root"),
                        "project_type": project_node.get("project_type"),
                        "tech_stack": record.get("tech_stack", []),
                        "dependencies": record.get("dependencies", []),
                        "statistics": statistics,
                    }
                return None
                
        except Exception as e:
            # Neo4j 是可选的，查询失败时记录警告而不是错误
            logger.warning(
                "project.storage.neo4j.get.error",
                message=f"Neo4j 查询失败（可选服务）: {str(e)}",
                project_id=project_id,
            )
            return None
    
    async def _get_arango_project(self, project_id: str) -> Optional[Dict[str, Any]]:
        """从 ArangoDB 获取项目信息"""
        try:
            manager = get_connection_manager()
            client = manager.get_driver()
            
            if not client:
                await manager.connect()
                client = manager.get_driver()
                if not client:
                    return None
            
            # 查询项目
            project_doc = client.collection("projects").get(project_id)
            if not project_doc:
                return None
            
            # 查询技术栈
            tech_query = f"""
            FOR v IN 1..1 OUTBOUND 'projects/{project_id}' uses
            RETURN v.name
            """
            tech_cursor = client.aql.execute(tech_query)
            tech_stack = [tech["name"] for tech in tech_cursor]
            
            # 查询依赖
            dep_query = f"""
            FOR v IN 1..1 OUTBOUND 'projects/{project_id}' depends_on
            RETURN v.name
            """
            dep_cursor = client.aql.execute(dep_query)
            dependencies = [dep["name"] for dep in dep_cursor]
            
            return {
                "project_id": project_doc["_key"],
                "workspace_root": project_doc.get("workspace_root"),
                "project_type": project_doc.get("project_type"),
                "tech_stack": tech_stack,
                "dependencies": dependencies,
                "statistics": project_doc.get("statistics", {}),
            }
            
        except Exception as e:
            logger.error("project.storage.arango.get.error", message=str(e), exc_info=True)
            return None

