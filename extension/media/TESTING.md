# 前端代码测试指南

## 测试方法

### 方法 1: 使用测试页面（推荐）

1. **启动本地服务器**
   ```bash
   # 在项目根目录运行
   npx http-server media -p 8080
   # 或使用 Python
   cd media && python -m http.server 8080
   ```

2. **打开测试页面**
   - 访问：`http://localhost:8080/test.html`
   - 在页面中测试不同的 diff 格式

3. **测试用例**
   - 基础 Git Diff 格式
   - 新文件创建（带 Accept/Reject 按钮）
   - 包含元信息的消息（"文件："、"语言："）
   - 自定义测试内容

### 方法 2: 在 VS Code 扩展中测试

1. **启动扩展调试**
   - 按 `F5` 启动扩展调试
   - 或使用命令面板：`Debug: Start Debugging`

2. **打开扩展面板**
   - 使用命令：`AI Coding: 打开面板`
   - 或从侧边栏打开

3. **发送测试消息**
   ```
   文件：src/test.js
   
   ```diff
   diff --git a/src/test.js b/src/test.js
   new file mode 100644
   --- /dev/null
   +++ b/src/test.js
   @@ -0,0 +1,3 @@
   +function test() {
   +  return 'test';
   +}
   ```
   ```

4. **验证功能**
   - ✅ Diff 是否正确渲染
   - ✅ 文件路径是否正确提取
   - ✅ Accept/Reject 按钮是否显示（新文件）
   - ✅ 展开/收起功能是否正常
   - ✅ 复制按钮是否工作

### 方法 3: 浏览器控制台测试

1. **打开测试页面**
   - 使用本地服务器打开 `test.html`

2. **打开开发者工具**
   - 按 `F12` 打开控制台

3. **直接测试函数**
   ```javascript
   // 导入模块
   import { renderDiffCodeBlock } from './js/view/diffRenderer.js';
   import { processMessageContent } from './js/utils/messageFormatter.js';
   
   // 测试 diff 渲染
   const diff = `diff --git a/test.js b/test.js
   --- a/test.js
   +++ b/test.js
   @@ -1,3 +1,5 @@
   -old
   +new
   +more`;
   
   const result = renderDiffCodeBlock(diff, {});
   console.log(result);
   ```

## 测试检查清单

### Diff 渲染功能
- [ ] 基础 Git Diff 格式识别
- [ ] 新文件检测（`--- /dev/null`）
- [ ] 文件路径提取（从 `diff --git`、`+++` 行）
- [ ] 路径规范化（绝对路径转相对路径）
- [ ] 语言标签识别（根据文件扩展名）
- [ ] 增删行数统计
- [ ] 代码块渲染（普通代码块显示）

### 消息处理功能
- [ ] Markdown 代码块识别（```）
- [ ] 元信息提取（"文件："、"语言："）
- [ ] 上下文传递（代码块之间的元信息）
- [ ] 普通代码块渲染
- [ ] Workflow 代码块渲染

### 交互功能
- [ ] Accept 按钮（新文件）
- [ ] Reject 按钮（新文件）
- [ ] Copy 按钮
- [ ] 展开/收起功能
- [ ] 按钮点击事件绑定

### 边界情况
- [ ] 空 diff
- [ ] 无效格式
- [ ] 嵌套代码块
- [ ] 特殊字符转义
- [ ] 长文件路径
- [ ] 多文件 diff

## 常见问题

### Q: 测试页面无法加载模块？
**A:** 确保使用本地服务器运行，不能直接打开 HTML 文件（CORS 限制）。


### Q: 样式不正确？
**A:** 确保 `css/styles.css` 已加载。检查浏览器控制台的资源加载错误。

### Q: 按钮不工作？
**A:** 检查控制台是否有 JavaScript 错误。确保事件监听器已正确绑定。

## 调试技巧

1. **使用浏览器开发者工具**
   - 检查元素，查看生成的 HTML 结构
   - 查看控制台错误和警告
   - 使用 Network 标签检查资源加载

2. **添加 console.log**
   ```javascript
   // 在 diffRenderer.js 中添加
   console.log('Diff info:', diffInfo);
   console.log('Rendered HTML:', result);
   ```

3. **测试单个函数**
   ```javascript
   // 在控制台中测试
   import { normalizeFilePath } from './js/utils/formatUtils.js';
   normalizeFilePath('E:\\project\\src\\app.js'); // 应该返回 'src/app.js'
   ```

## 下一步

- [ ] 添加单元测试框架（Jest/Vitest）
- [ ] 添加自动化测试用例
- [ ] 添加性能测试
- [ ] 添加视觉回归测试

