/**
 * 读取函数调用图工具
 * 分析函数之间的调用关系
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ToolDefinition, ToolContext, ToolResult, ToolCategory, ToolArchitecture } from '../../types';
import { validateWorkspacePath } from '../../permissions';
import { logger } from '../../../observability/logger';

/**
 * 函数调用信息
 */
interface FunctionCall {
  caller: {
    file: string;
    function: string;
    line: number;
  };
  callee: {
    file: string;
    function: string;
    line?: number;
  };
}

/**
 * 调用图信息
 */
interface CallGraph {
  functionName?: string;
  filePath?: string;
  direction: 'up' | 'down' | 'both';
  calls: FunctionCall[];
  summary: {
    totalCalls: number;
    callers: number;
    callees: number;
    files: string[];
  };
}

/**
 * 从代码中提取函数调用（轻量级，基于正则）
 */
function extractFunctionCalls(
  content: string,
  filePath: string,
  targetFunction?: string,
  direction: 'up' | 'down' | 'both' = 'both'
): FunctionCall[] {
  const calls: FunctionCall[] = [];
  const lines = content.split('\n');
  const ext = path.extname(filePath).toLowerCase();
  const isPython = ext === '.py';
  const isJS = ['.js', '.jsx', '.ts', '.tsx'].includes(ext);

  // 提取函数定义
  const functionDefinitions: Array<{ name: string; line: number }> = [];
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    if (isPython) {
      // Python函数定义
      const defMatch = line.match(/^def\s+([a-zA-Z_][0-9a-zA-Z_]*)\s*\(/);
      if (defMatch) {
        functionDefinitions.push({ name: defMatch[1], line: i + 1 });
      }
      
      // Python函数调用
      if (targetFunction) {
        const callMatch = line.match(new RegExp(`\\b${targetFunction}\\s*\\(`));
        if (callMatch) {
          // 找到调用targetFunction的地方
          const callerMatch = lines.slice(0, i + 1).reverse().find(l => {
            const m = l.match(/^def\s+([a-zA-Z_][0-9a-zA-Z_]*)\s*\(/);
            return m;
          });
          if (callerMatch) {
            const callerName = callerMatch.match(/^def\s+([a-zA-Z_][0-9a-zA-Z_]*)\s*\(/)?.[1];
            if (callerName) {
              calls.push({
                caller: { file: filePath, function: callerName, line: i + 1 },
                callee: { file: filePath, function: targetFunction }
              });
            }
          }
        }
      }
    } else if (isJS) {
      // JavaScript/TypeScript函数定义
      const funcMatch = line.match(/(?:export\s+)?(?:async\s+)?(?:function\*?\s+)?([a-zA-Z_$][0-9a-zA-Z_$]*)\s*\(/);
      if (funcMatch) {
        functionDefinitions.push({ name: funcMatch[1], line: i + 1 });
      }
      
      // JavaScript/TypeScript函数调用
      if (targetFunction) {
        const callMatch = line.match(new RegExp(`\\b${targetFunction}\\s*\\(`));
        if (callMatch) {
          // 找到调用targetFunction的地方
          const callerMatch = lines.slice(0, i + 1).reverse().find(l => {
            const m = l.match(/(?:export\s+)?(?:async\s+)?(?:function\*?\s+)?([a-zA-Z_$][0-9a-zA-Z_$]*)\s*\(/);
            return m;
          });
          if (callerMatch) {
            const callerName = callerMatch.match(/(?:export\s+)?(?:async\s+)?(?:function\*?\s+)?([a-zA-Z_$][0-9a-zA-Z_$]*)\s*\(/)?.[1];
            if (callerName) {
              calls.push({
                caller: { file: filePath, function: callerName, line: i + 1 },
                callee: { file: filePath, function: targetFunction }
              });
            }
          }
        }
      }
    }
  }

  return calls;
}

/**
 * 读取调用图工具定义
 */
export const readCallGraphTool: ToolDefinition = {
  name: 'read_call_graph',
  description: '读取函数调用图。分析函数之间的调用关系，支持向上（调用者）和向下（被调用者）追踪。用于定位bug和理解代码流程。',
  category: ToolCategory.CODE_ANALYSIS,
  architecture: ToolArchitecture.STATIC_ANALYSIS,
  parameters: {
    type: 'object',
    properties: {
      functionName: {
        type: 'string',
        description: '函数名（可选，如果不提供则分析整个项目）'
      },
      filePath: {
        type: 'string',
        description: '文件路径（如果提供functionName则必需）'
      },
      direction: {
        type: 'string',
        enum: ['up', 'down', 'both'],
        description: '追踪方向：up（调用者）、down（被调用者）、both（双向）',
        default: 'both'
      },
      maxDepth: {
        type: 'number',
        description: '最大深度（可选，默认3）',
        default: 3
      }
    },
    required: []
  },
  permissions: [
    {
      type: 'read',
      resource: 'file:**'
    }
  ],
  handler: async (params: any, context: ToolContext): Promise<ToolResult> => {
    const startTime = Date.now();
    const { functionName, filePath, direction = 'both', maxDepth = 3 } = params;

    try {
      // 如果提供了函数名，必须提供文件路径
      if (functionName && !filePath) {
        return {
          success: false,
          error: '如果提供functionName，必须提供filePath'
        };
      }

      // 如果提供了文件路径，分析该文件
      if (filePath) {
        const pathValidation = validateWorkspacePath(filePath, context.workspaceRoot);
        if (!pathValidation.valid) {
          return {
            success: false,
            error: pathValidation.reason
          };
        }

        const absolutePath = path.resolve(context.workspaceRoot, filePath);
        const content = await fs.readFile(absolutePath, 'utf-8');

        // 提取函数调用
        const calls = extractFunctionCalls(content, filePath, functionName, direction);

        const callers = calls.map(c => c.caller.function);
        const callees = calls.map(c => c.callee.function);
        const uniqueCallers = Array.from(new Set(callers));
        const uniqueCallees = Array.from(new Set(callees));

        return {
          success: true,
          data: {
            functionName,
            filePath,
            direction,
            calls,
            summary: {
              totalCalls: calls.length,
              callers: uniqueCallers.length,
              callees: uniqueCallees.length,
              files: [filePath]
            }
          } as CallGraph,
          metadata: {
            duration: Date.now() - startTime
          }
        };
      }

      // 如果没有提供文件路径，返回提示
      return {
        success: false,
        error: '请提供filePath参数，或同时提供functionName和filePath参数'
      };
    } catch (error: any) {
      logger.error('local-service.tools', 'readCallGraph.error', '调用图分析失败', {
        functionName,
        filePath,
        error: error.message,
        traceId: context.traceId
      });

      return {
        success: false,
        error: `Failed to read call graph: ${error.message}`
      };
    }
  }
};

