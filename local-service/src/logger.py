"""
日志模块
使用 structlog 进行结构化日志记录
"""

import logging
import sys

import structlog

from .config import get_config

# 创建自定义 JSONRenderer，确保中文字符不被转义
def create_json_renderer():
    """创建支持中文的 JSON 渲染器"""
    # JSONRenderer 接受 json.dumps 的关键字参数，直接传入 ensure_ascii=False
    return structlog.processors.JSONRenderer(ensure_ascii=False)

# 配置 structlog
structlog.configure(
    processors=[
        structlog.stdlib.filter_by_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.stdlib.PositionalArgumentsFormatter(),
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.UnicodeDecoder(),
        create_json_renderer() if not get_config().debug else structlog.dev.ConsoleRenderer(),
    ],
    wrapper_class=structlog.stdlib.BoundLogger,
    context_class=dict,
    logger_factory=structlog.stdlib.LoggerFactory(),
    cache_logger_on_first_use=True,
)

# 配置标准库 logging
config = get_config()
logging.basicConfig(
    format="%(message)s",
    stream=sys.stdout,
    level=getattr(logging, config.log_level.upper(), logging.INFO),
)


def get_logger(name: str) -> structlog.stdlib.BoundLogger:
    """
    获取日志记录器
    
    Args:
        name: 日志记录器名称（通常是模块名）
        
    Returns:
        配置好的日志记录器
    """
    return structlog.get_logger(name)

