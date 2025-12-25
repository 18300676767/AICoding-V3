/**
 * 极简工具触发脚本
 * 目的：强制让 LLM 按指定 JSON 触发工具调用，验证解析与执行链路。
 *
 * 用法：
 *   node tool_trigger.js
 *
 * 说明：
 * - 每个用例用尽量短的提示，避免上下文过长。
 * - 仅测试关键工具（示例：apply_code_changes、list_files）。
 */

const http = require('http');
const path = require('path');

const LOCAL_SERVICE_PORT = process.env.PORT || 3001;
// 方案B：工作区设为项目根 E:/open/AutoCoding，文件路径使用 tests/... 前缀
const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..');

/**
 * 构造一个极简的 /chat/stream 请求（SSE），可触发工具调用。
 * 返回累积的文本内容。
 */
function callChatStream(payload) {
  const postData = JSON.stringify(payload);

  const options = {
    hostname: 'localhost',
    port: LOCAL_SERVICE_PORT,
    path: '/chat/stream',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData),
      Accept: 'text/event-stream',
    },
    timeout: 30000,
  };

  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let full = '';
      res.on('data', (chunk) => {
        const text = chunk.toString();
        full += text;
      });
      res.on('end', () => resolve(full));
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

/**
 * 构造一个强制触发 apply_code_changes 的 user prompt
 * 目标：让 LLM 只输出工具调用 JSON，不输出其他文本。
 */
function buildApplyCodeChangesPrompt() {
  const diff = [
    'diff --git a/tests/calculator/dummy.txt b/tests/calculator/dummy.txt',
    '--- /dev/null',
    '+++ b/tests/calculator/dummy.txt',
    '@@ -0,0 +1 @@',
    '+hello-from-tool-trigger',
  ].join('\n');

  return (
    '请不要输出任何解释或代码块，只输出严格的 JSON：' +
    '\n\n```json\n' +
    JSON.stringify(
      {
        tool: 'apply_code_changes',
        params: {
          changes: [
            {
              filePath: 'tests/calculator/dummy.txt',
              diff,
            },
          ],
        },
      },
      null,
      2
    ) +
    '\n```\n\n' +
    '禁止输出除上述 JSON 之外的任何内容。'
  );
}

/**
 * 构造一个触发 list_files 的 user prompt
 */
function buildListFilesPrompt() {
  return (
    '请不要输出任何解释或代码块，只输出严格的 JSON：' +
    '\n\n```json\n' +
    JSON.stringify(
      {
        tool: 'list_files',
        params: {
          directory: '.',
          recursive: false,
        },
      },
      null,
      2
    ) +
    '\n```\n\n' +
    '禁止输出除上述 JSON 之外的任何内容。'
  );
}

async function main() {
  const cases = [
    {
      id: 'apply_code_changes',
      description: '强制触发 apply_code_changes 创建 tests/calculator/dummy.txt',
      message: buildApplyCodeChangesPrompt(),
    },
    {
      id: 'list_files',
      description: '强制触发 list_files',
      message: buildListFilesPrompt(),
    },
  ];

  for (const c of cases) {
    console.log('='.repeat(80));
    console.log(`用例: ${c.id} - ${c.description}`);
    console.log('调用 /chat/stream ...');

    try {
      const resText = await callChatStream({
        message: c.message,
        workspaceRoot: WORKSPACE_ROOT,
        model: undefined, // 使用默认模型
        traceId: `tool-trigger-${c.id}-${Date.now()}`,
      });

      console.log('SSE 原始响应 (截断 2000 字符):');
      console.log(resText.slice(0, 2000));
      console.log('\n-- 完成 --\n');
    } catch (err) {
      console.error(`❌ 失败: ${err.message}`);
    }
  }

  console.log('所有用例完成。请检查 local-service 日志，确认是否出现 tool.executed / apply_code_changes 执行记录，并检查 tests/calculator/dummy.txt 是否落盘。');
}

main().catch((err) => {
  console.error('❌ 脚本异常:', err);
  process.exit(1);
});

