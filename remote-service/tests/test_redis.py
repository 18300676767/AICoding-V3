"""
Redis 存储模块测试
"""

import pytest

pytestmark = pytest.mark.asyncio


@pytest.mark.skip(reason="需要 Redis 服务运行")
async def test_redis_connection():
    """测试 Redis 连接"""
    from storage.redis.src.modules.connection import get_connection_manager

    manager = get_connection_manager()
    client = await manager.get_client()
    assert client is not None

    # 测试 ping
    is_connected = await manager.ping()
    assert is_connected is True


@pytest.mark.skip(reason="需要 Redis 服务运行")
async def test_state_store():
    """测试状态存储"""
    from storage.redis.src.modules.state import StateStore

    store = StateStore()
    await store.set("test_key", {"test": "value"})
    value = await store.get("test_key")
    assert value == {"test": "value"}

    await store.delete("test_key")
    exists = await store.exists("test_key")
    assert exists is False


@pytest.mark.skip(reason="需要 Redis 服务运行")
async def test_queue_manager():
    """测试队列管理"""
    from storage.redis.src.modules.queue import QueueManager

    queue = QueueManager("test_queue")
    await queue.push("task1", priority=1)
    await queue.push("task2", priority=2)

    size = await queue.size()
    assert size == 2

    item = await queue.pop()
    assert item == "task2"  # 高优先级先出

    await queue.clear()


@pytest.mark.skip(reason="需要 Redis 服务运行")
async def test_cache_manager():
    """测试缓存管理"""
    from storage.redis.src.modules.cache import CacheManager

    cache = CacheManager()
    await cache.set("test_key", {"test": "value"})
    value = await cache.get("test_key")
    assert value == {"test": "value"}

    await cache.delete("test_key")
    value = await cache.get("test_key")
    assert value is None

