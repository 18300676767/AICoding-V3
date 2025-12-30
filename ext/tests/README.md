# 测试文档

## 测试结构

```
tests/
├── core/                    # 核心框架测试
│   ├── event-bus.test.ts
│   ├── dependency-injector.test.ts
│   ├── module-registry.test.ts
│   └── integration-manager.test.ts
│
├── features/                # 功能模块测试
│   ├── editor/             # 编辑器功能测试
│   └── suggestion/          # 代码提示功能测试
│
└── jest.config.js           # Jest 配置
```

## 运行测试

```bash
# 安装依赖
npm install --save-dev jest ts-jest @types/jest

# 运行所有测试
npm test

# 运行特定测试文件
npm test event-bus.test.ts

# 生成覆盖率报告
npm test -- --coverage
```

## 测试规范

1. **单元测试**：每个模块都应该有对应的单元测试
2. **覆盖率**：核心框架代码覆盖率应达到 80% 以上
3. **测试命名**：使用描述性的测试名称
4. **测试隔离**：每个测试应该独立，不依赖其他测试的状态

