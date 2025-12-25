## Chat 接口文件上下文要求（严格模式）

- 适用：`/chat` 与 `/chat/stream`，当意图为 CodeGen/Modify 时。
- 必须提供 `files` 数组，否则请求会被拒绝（400 MissingContext）。
- `files` 结构：
  ```json
  [
    { "path": "src/foo.ts", "content": "<文件原文>", "mtime": "<可选>", "hash": "<可选>" }
  ]
  ```
- 仅允许修改已提供内容的文件；需要更多文件时先读取并补充到 `files`。
- 服务端会将 `files` 注入提示词，并限制 CodeGen/Modify 必须基于这些真实内容，防止幻想改动。

建议调用流程：
1. 先通过读取接口/工具获取目标文件内容（含最新版本）。
2. 携带 `files` 发送到 `/chat` 或 `/chat/stream`。
3. 接收标准 diff，按需应用。

