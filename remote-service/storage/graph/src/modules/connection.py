"""
图数据库连接管理
支持 Neo4j 和 ArangoDB
"""

from typing import Any, Optional

from backend.src.config import get_config
from backend.src.logger import get_logger

logger = get_logger(__name__)


class GraphDBConnectionManager:
    """图数据库连接管理器"""

    def __init__(self):
        """初始化连接管理器"""
        self._neo4j_driver: Optional[Any] = None
        self._arango_client: Optional[Any] = None
        config = get_config()
        self._config = config.graph_db
        self._provider = self._config.provider.lower()

    async def connect(self) -> None:
        """建立图数据库连接"""
        if self._provider == "neo4j":
            await self._connect_neo4j()
        elif self._provider == "arangodb":
            await self._connect_arangodb()
        else:
            raise ValueError(f"Unsupported graph database provider: {self._provider}")

    async def _connect_neo4j(self) -> None:
        """连接 Neo4j"""
        try:
            from neo4j import AsyncGraphDatabase

            self._neo4j_driver = AsyncGraphDatabase.driver(
                self._config.uri,
                auth=(self._config.user, self._config.password),
            )
            # 验证连接
            await self._neo4j_driver.verify_connectivity()
            logger.info("graphdb.neo4j.connected", uri=self._config.uri)
        except ImportError:
            logger.warning("graphdb.neo4j.missing", error="neo4j driver not installed")
            raise
        except Exception as e:
            # Neo4j 是可选的，连接失败时记录警告而不是错误
            logger.warning(
                "graphdb.neo4j.connection_failed",
                message=f"Neo4j 连接失败（可选服务）: {str(e)}",
                uri=self._config.uri,
            )
            # 清理 driver 对象，避免后续使用
            self._neo4j_driver = None
            raise

    async def _connect_arangodb(self) -> None:
        """连接 ArangoDB"""
        try:
            from arango import ArangoClient

            client = ArangoClient(hosts=self._config.uri)
            self._arango_client = client.db(
                self._config.database,
                username=self._config.user,
                password=self._config.password,
            )
            logger.info("graphdb.arangodb.connected", uri=self._config.uri)
        except ImportError:
            logger.warning("graphdb.arangodb.missing", error="python-arango not installed")
        except Exception as e:
            logger.error("graphdb.arangodb.error", message=str(e), exc_info=True)
            raise

    async def disconnect(self) -> None:
        """断开连接"""
        if self._neo4j_driver:
            await self._neo4j_driver.close()
            self._neo4j_driver = None
        if self._arango_client:
            # ArangoDB 客户端通常不需要显式关闭
            self._arango_client = None

    def get_driver(self):
        """获取数据库驱动（Neo4j 或 ArangoDB）"""
        if self._provider == "neo4j":
            return self._neo4j_driver
        elif self._provider == "arangodb":
            return self._arango_client
        return None


# 全局连接管理器实例
_connection_manager: Optional[GraphDBConnectionManager] = None


def get_connection_manager() -> GraphDBConnectionManager:
    """获取连接管理器实例（单例）"""
    global _connection_manager
    if _connection_manager is None:
        _connection_manager = GraphDBConnectionManager()
    return _connection_manager

