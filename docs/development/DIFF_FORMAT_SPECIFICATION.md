# Diff格式规范

## 概述

本规范定义了代码变更工具（`apply_code_changes`）接受的diff格式标准。**所有LLM生成的代码变更必须严格遵循此格式**。

## 格式要求

### 1. 标准Git Diff格式

必须使用标准的Git diff格式（unified diff format），包含以下必需部分：

```
diff --git a/path/to/file b/path/to/file
--- a/path/to/file
+++ b/path/to/file
@@ -start,count +start,count @@
 上下文行（保持不变）
-删除的行（以-开头）
+新增的行（以+开头）
 上下文行（保持不变）
```

### 2. 必需组件

#### 2.1 Diff头部
```
diff --git a/<原路径> b/<新路径>
```
- `a/` 和 `b/` 前缀是必需的
- 路径使用正斜杠 `/` 分隔
- 路径相对于工作区根目录

#### 2.2 文件路径声明
```
--- a/<原路径>
+++ b/<新路径>
```
- 新文件：`--- /dev/null` 或 `--- a/<路径>`（如果文件不存在）
- 删除文件：`+++ /dev/null`
- 修改文件：两个路径都指向实际文件

#### 2.3 Hunk头部
```
@@ -start,count +start,count @@
```
- `-start,count`：原文件的行号和行数
- `+start,count`：新文件的行号和行数
- 行号从1开始
- 如果count为0，可以省略（如 `@@ -5 +5 @@`）

#### 2.4 内容行
- **上下文行**：以空格开头，保持不变的内容
- **删除行**：以 `-` 开头（不是 `---`），要删除的内容
- **新增行**：以 `+` 开头（不是 `+++`），要添加的内容

### 3. 示例

#### 3.1 创建新文件
```
diff --git a/src/utils/helper.ts b/src/utils/helper.ts
new file mode 100644
index 0000000..1234567
--- /dev/null
+++ b/src/utils/helper.ts
@@ -0,0 +1,10 @@
+export function helper() {
+  return 'Hello';
+}
+
+export function add(a: number, b: number) {
+  return a + b;
+}
```

#### 3.2 修改现有文件
```
diff --git a/src/app.ts b/src/app.ts
index 1234567..abcdefg 100644
--- a/src/app.ts
+++ b/src/app.ts
@@ -5,7 +5,9 @@ import { helper } from './utils/helper';
 
 function main() {
   console.log('Start');
+  const result = helper();
+  console.log(result);
   console.log('End');
 }
```

#### 3.3 删除文件
```
diff --git a/src/old.ts b/src/old.ts
deleted file mode 100644
index 1234567..0000000
--- a/src/old.ts
+++ /dev/null
@@ -1,5 +0,0 @@
-export function old() {
-  return 'old';
-}
```

### 4. 多文件变更

多个文件的变更应该分别列出，每个文件一个diff块：

```
diff --git a/file1.ts b/file1.ts
--- a/file1.ts
+++ b/file1.ts
@@ -1,3 +1,4 @@
 line1
+line2
 line3

diff --git a/file2.ts b/file2.ts
--- a/file2.ts
+++ b/file2.ts
@@ -1,2 +1,3 @@
 line1
+line2
 line3
```

### 5. 重要规则

#### 5.1 路径规则
- ✅ **必须使用相对路径**（相对于工作区根目录）
- ✅ **使用正斜杠 `/`** 作为路径分隔符
- ✅ **路径必须准确**，与实际文件路径完全匹配
- ❌ 禁止使用绝对路径
- ❌ 禁止使用反斜杠 `\`

#### 5.2 行号规则
- ✅ **行号从1开始**（不是0）
- ✅ **hunk头部必须准确**反映实际变更
- ✅ **上下文行数应该合理**（通常3-5行）

#### 5.3 内容规则
- ✅ **保持原有缩进和格式**
- ✅ **不要修改无关代码**
- ✅ **确保语法正确**

#### 5.4 特殊字符
- ✅ **换行符使用 `\n`**
- ✅ **制表符使用 `\t`**
- ✅ **特殊字符需要转义**

### 6. 常见错误

#### ❌ 错误示例1：缺少diff头部
```
--- a/file.ts
+++ b/file.ts
@@ -1,3 +1,4 @@
```
**问题**：缺少 `diff --git` 行

#### ❌ 错误示例2：路径格式错误
```
diff --git a\\file.ts b\\file.ts
```
**问题**：使用了反斜杠，应该使用正斜杠

#### ❌ 错误示例3：hunk格式错误
```
@@ -1 +1 @@
```
**问题**：缺少行数，应该是 `@@ -1,3 +1,4 @@`

#### ❌ 错误示例4：内容格式错误
```
-删除的行
+新增的行
```
**问题**：缺少上下文行，应该包含周围的代码

### 7. 验证

在应用diff之前，系统会验证：
1. ✅ diff格式是否完整
2. ✅ 文件路径是否有效
3. ✅ hunk头部是否准确
4. ✅ 路径是否在工作区内

### 8. 在提示词中的使用

当要求LLM生成代码变更时，必须在提示词中明确说明：

```
请使用标准的Git diff格式输出代码变更，格式要求：
1. 必须包含 diff --git 头部
2. 必须包含 --- 和 +++ 行
3. 必须包含 @@ hunk头部
4. 使用相对路径（相对于工作区根目录）
5. 使用正斜杠作为路径分隔符
6. 保持上下文行（以空格开头）
7. 删除行以 - 开头
8. 新增行以 + 开头

示例格式：
diff --git a/path/to/file b/path/to/file
--- a/path/to/file
+++ b/path/to/file
@@ -start,count +start,count @@
 上下文行
-删除的行
+新增的行
```

## 参考

- [Git Diff Format](https://git-scm.com/docs/diff-format)
- [Unified Diff Format](https://en.wikipedia.org/wiki/Diff#Unified_format)

