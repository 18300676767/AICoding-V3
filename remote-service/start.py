#!/usr/bin/env python
"""
Remote Service 启动脚本
"""

import uvicorn
from backend.src.config import get_config

if __name__ == "__main__":
    config = get_config()
    
    print(f"🚀 Starting {config.app_name} v{config.app_version}")
    print(f"📍 Server: http://{config.host}:{config.port}")
    print(f"📚 API Docs: http://{config.host}:{config.port}/docs")
    print(f"❤️  Health: http://{config.host}:{config.port}/health")
    print(f"📊 Metrics: http://{config.host}:{config.port}/metrics")
    print(f"🔧 Debug: {config.debug}")
    print("-" * 50)
    
    uvicorn.run(
        "backend.src.main:app",
        host=config.host,
        port=config.port,
        reload=config.debug,
        workers=config.workers if not config.debug else 1,
        log_level=config.log_level.lower(),
    )

