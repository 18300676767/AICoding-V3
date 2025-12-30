#!/usr/bin/env python
"""
Local Service 启动脚本
"""

import uvicorn
from src.config import get_config

if __name__ == "__main__":
    config = get_config()
    
    print(f"🚀 Starting Local Service v0.1.0")
    print(f"📍 Server: http://{config.host}:{config.port}")
    print(f"📚 API Docs: http://{config.host}:{config.port}/docs")
    print(f"❤️  Health: http://{config.host}:{config.port}/health")
    print(f"🔧 Debug: {config.debug}")
    print("-" * 50)
    
    uvicorn.run(
        "src.main:app",
        host=config.host,
        port=config.port,
        reload=config.debug,
        log_level=config.log_level.lower(),
    )

