"""
队列管理
使用 Redis 实现任务队列和消息队列
"""

from typing import Any, Optional

from backend.src.logger import get_logger

from .connection import get_connection_manager

logger = get_logger(__name__)


class QueueManager:
    """队列管理器"""

    def __init__(self, queue_name: str = "default"):
        """
        初始化队列管理器

        Args:
            queue_name: 队列名称
        """
        self.queue_name = f"queue:{queue_name}"

    async def push(self, item: Any, priority: int = 0) -> None:
        """
        推送任务到队列

        Args:
            item: 任务项（可以是任意可序列化的对象）
            priority: 优先级（数字越大优先级越高）
        """
        try:
            import json

            client = await get_connection_manager().get_client()

            # 序列化任务
            if isinstance(item, (dict, list)):
                item_str = json.dumps(item, ensure_ascii=False)
            else:
                item_str = str(item)

            # 使用有序集合实现优先级队列
            score = float(priority)
            await client.zadd(self.queue_name, {item_str: score})
        except Exception as e:
            logger.error("queue.push.error", message=str(e), exc_info=True)
            raise

    async def pop(self, timeout: int = 0) -> Optional[Any]:
        """
        从队列弹出任务

        Args:
            timeout: 超时时间（秒），0 表示非阻塞

        Returns:
            任务项，如果队列为空则返回 None
        """
        try:
            import json

            client = await get_connection_manager().get_client()

            # 从有序集合中获取最高优先级的任务
            result = await client.zpopmax(self.queue_name, count=1)

            if not result:
                return None

            item_str, _ = result[0]

            # 反序列化
            try:
                return json.loads(item_str)
            except json.JSONDecodeError:
                return item_str
        except Exception as e:
            logger.error("queue.pop.error", message=str(e), exc_info=True)
            return None

    async def size(self) -> int:
        """
        获取队列大小

        Returns:
            队列中的任务数量
        """
        try:
            client = await get_connection_manager().get_client()
            return await client.zcard(self.queue_name)
        except Exception as e:
            logger.error("queue.size.error", message=str(e))
            return 0

    async def clear(self) -> None:
        """清空队列"""
        try:
            client = await get_connection_manager().get_client()
            await client.delete(self.queue_name)
        except Exception as e:
            logger.error("queue.clear.error", message=str(e), exc_info=True)

