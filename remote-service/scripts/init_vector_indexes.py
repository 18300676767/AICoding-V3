"""
初始化 Neo4j 向量索引脚本
用于创建所有向量索引
"""

import asyncio
import sys
from pathlib import Path

# 添加项目根目录到路径
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

from backend.src.logger import get_logger
from storage.graph.src.modules.vector_index import get_vector_index

logger = get_logger(__name__)


async def main():
    """主函数"""
    logger.info("vector_index.init.start", message="开始初始化向量索引")
    
    try:
        vector_index = get_vector_index()
        results = await vector_index.create_indexes()
        
        success_count = sum(1 for success in results.values() if success)
        total_count = len(results)
        
        logger.info(
            "vector_index.init.completed",
            message="向量索引初始化完成",
            success_count=success_count,
            total_count=total_count,
            results=results,
        )
        
        print(f"\n✅ 向量索引初始化完成：{success_count}/{total_count} 成功")
        for index_key, success in results.items():
            status = "✅" if success else "❌"
            print(f"  {status} {index_key}")
        
        return 0 if success_count == total_count else 1
        
    except Exception as e:
        logger.error(
            "vector_index.init.error",
            message=f"初始化向量索引失败: {str(e)}",
            exc_info=True,
        )
        print(f"\n❌ 初始化向量索引失败: {str(e)}")
        return 1


if __name__ == "__main__":
    exit_code = asyncio.run(main())
    sys.exit(exit_code)

