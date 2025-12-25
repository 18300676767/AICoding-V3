#!/bin/bash
# 最小闭环测试脚本

echo "=== 测试本地服务最小闭环 ==="

# 1. 健康检查
echo "1. 健康检查..."
curl -s http://localhost:3001/health | jq .

# 2. 预览差异
echo -e "\n2. 预览差异..."
curl -s -X POST http://localhost:3001/fs/preview-diff \
  -H "Content-Type: application/json" \
  -d '{
    "changes": [
      {"op":"create","path":"test.txt","content":"Hello, AI Coding!"}
    ],
    "traceId":"test-123"
  }' | jq .

# 3. 应用差异
echo -e "\n3. 应用差异..."
curl -s -X POST http://localhost:3001/fs/apply-diff \
  -H "Content-Type: application/json" \
  -d '{
    "changes": [
      {"op":"create","path":"test.txt","content":"Hello, AI Coding!"}
    ],
    "atomic": true,
    "createSnapshot": true,
    "traceId":"test-456"
  }' | jq .

# 4. 执行命令
echo -e "\n4. 执行命令..."
curl -s -X POST http://localhost:3001/exec \
  -H "Content-Type: application/json" \
  -d '{
    "cmd":"node",
    "args":["--version"],
    "traceId":"test-789"
  }' | jq .

echo -e "\n=== 测试完成 ==="

