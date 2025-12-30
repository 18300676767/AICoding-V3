"""
代码关系存储和查询
存储和查询代码之间的调用关系、依赖关系等
"""

from typing import Any, Optional

from backend.src.logger import get_logger

from .connection import get_connection_manager

logger = get_logger(__name__)


class RelationshipStore:
    """关系存储"""

    async def store_call_relationship(
        self,
        caller_file: str,
        caller_function: str,
        callee_file: str,
        callee_function: str,
    ) -> None:
        """
        存储函数调用关系

        Args:
            caller_file: 调用者文件路径
            caller_function: 调用者函数名
            callee_file: 被调用者文件路径
            callee_function: 被调用者函数名
        """
        manager = get_connection_manager()
        provider = manager._provider

        if provider == "neo4j":
            await self._store_neo4j_call(
                caller_file, caller_function, callee_file, callee_function
            )
        elif provider == "arangodb":
            await self._store_arango_call(
                caller_file, caller_function, callee_file, callee_function
            )

    async def _store_neo4j_call(
        self,
        caller_file: str,
        caller_function: str,
        callee_file: str,
        callee_function: str,
    ) -> None:
        """在 Neo4j 中存储调用关系"""
        driver = get_connection_manager().get_driver()
        if not driver:
            return

        query = """
        MERGE (caller:Function {file: $caller_file, name: $caller_function})
        MERGE (callee:Function {file: $callee_file, name: $callee_function})
        MERGE (caller)-[:CALLS]->(callee)
        """
        async with driver.session() as session:
            await session.run(
                query,
                caller_file=caller_file,
                caller_function=caller_function,
                callee_file=callee_file,
                callee_function=callee_function,
            )

    async def _store_arango_call(
        self,
        caller_file: str,
        caller_function: str,
        callee_file: str,
        callee_function: str,
    ) -> None:
        """在 ArangoDB 中存储调用关系"""
        client = get_connection_manager().get_driver()
        if not client:
            return

        # 确保集合存在
        if not client.has_collection("functions"):
            client.create_collection("functions")
        if not client.has_collection("calls"):
            client.create_collection("calls", edge=True)

        # 创建或更新节点
        caller_id = f"{caller_file}::{caller_function}"
        callee_id = f"{callee_file}::{callee_function}"

        client.collection("functions").insert(
            {"_key": caller_id, "file": caller_file, "name": caller_function},
            overwrite=True,
        )
        client.collection("functions").insert(
            {"_key": callee_id, "file": callee_file, "name": callee_function},
            overwrite=True,
        )

        # 创建边
        client.collection("calls").insert(
            {"_from": f"functions/{caller_id}", "_to": f"functions/{callee_id}"},
            overwrite=True,
        )

    async def query_call_chain(
        self, file_path: str, function_name: str, depth: int = 3
    ) -> list[dict[str, Any]]:
        """
        查询调用链

        Args:
            file_path: 文件路径
            function_name: 函数名
            depth: 查询深度

        Returns:
            调用链列表
        """
        manager = get_connection_manager()
        provider = manager._provider

        if provider == "neo4j":
            return await self._query_neo4j_call_chain(file_path, function_name, depth)
        elif provider == "arangodb":
            return await self._query_arango_call_chain(file_path, function_name, depth)
        return []

    async def _query_neo4j_call_chain(
        self, file_path: str, function_name: str, depth: int
    ) -> list[dict[str, Any]]:
        """在 Neo4j 中查询调用链"""
        driver = get_connection_manager().get_driver()
        if not driver:
            return []

        query = f"""
        MATCH path = (start:Function {{file: $file_path, name: $function_name}})
        -[:CALLS*1..{depth}]->(end:Function)
        RETURN path
        LIMIT 100
        """
        async with driver.session() as session:
            result = await session.run(query, file_path=file_path, function_name=function_name)
            return [record["path"] async for record in result]

    async def _query_arango_call_chain(
        self, file_path: str, function_name: str, depth: int
    ) -> list[dict[str, Any]]:
        """在 ArangoDB 中查询调用链"""
        client = get_connection_manager().get_driver()
        if not client:
            return []

        function_id = f"{file_path}::{function_name}"
        query = f"""
        FOR v, e, p IN 1..{depth} OUTBOUND 'functions/{function_id}' calls
        RETURN p
        LIMIT 100
        """
        cursor = client.aql.execute(query)
        return list(cursor)

