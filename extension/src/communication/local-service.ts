/**
 * 本地服务通信模块
 * 职责：与本地 Sidecar 服务通信（HTTP）
 */

import axios, { AxiosInstance } from 'axios';

const LOCAL_SERVICE_URL = 'http://localhost:3001';

export interface ExecRequest {
  cmd: string;
  args: string[];
  cwd?: string;
  env?: Record<string, string>;
  timeoutMs?: number;
  confirm?: boolean;
  stream?: boolean;
  traceId?: string;
}

export interface ExecResponse {
  traceId: string;
  pid: number;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  truncated: boolean;
}

export interface PreviewDiffRequest {
  changes: Array<{
    op: 'create' | 'modify' | 'delete' | 'mkdirs';
    path: string;
    content?: string;
    patch?: string;
  }>;
  diffMode?: 'git' | 'text';
  traceId?: string;
}

export interface PreviewDiffResponse {
  traceId: string;
  preview: Array<{
    path: string;
    status: 'new' | 'modified' | 'deleted';
    diff: string;
  }>;
  conflicts: string[];
}

export interface ApplyDiffRequest {
  changes: Array<{
    op: 'create' | 'modify' | 'delete' | 'mkdirs';
    path: string;
    content?: string;
    patch?: string;
  }>;
  atomic?: boolean;
  createSnapshot?: boolean;
  traceId?: string;
  workspaceRoot?: string;
}

export interface ApplyDiffResponse {
  traceId: string;
  applied: Array<{
    path: string;
    status: 'created' | 'modified' | 'deleted';
    fullPath?: string; // 后端验证时使用的完整路径
  }>;
  snapshotId?: string;
  conflicts: string[];
  warnings: string[];
}

export interface RollbackRequest {
  snapshotId: string;
  traceId?: string;
}

export interface RollbackResponse {
  traceId: string;
  restored: boolean;
}

export interface ChatRequest {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  model?: string;
  traceId?: string;
  workspaceRoot?: string;
  openFiles?: Array<{ path: string; content: string; language?: string }>;
}

export interface ChatResponse {
  traceId: string;
  message: string;
  model: string;
  done: boolean;
  totalDuration?: number;
  loadDuration?: number;
  promptEvalCount?: number;
  promptEvalDuration?: number;
  evalCount?: number;
  evalDuration?: number;
}

export interface LLMStatusResponse {
  available: boolean;
  models: string[];
  defaultModel: string;
  baseURL: string;
  error?: string;
}

export interface ProjectStructure {
  type: 'node' | 'python' | 'unknown';
  srcDir?: string;
  componentsDir?: string;
  testDir?: string;
  configFiles: string[];
}

export interface PathSuggestion {
  path: string;
  reason: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface SuggestPathRequest {
  fileName: string;
  fileType?: 'component' | 'util' | 'test' | 'config' | 'page' | 'api' | 'unknown';
}

export interface SuggestPathResponse {
  suggestions: PathSuggestion[];
}

export interface ValidatePathRequest {
  path: string;
}

export interface ValidatePathResponse {
  valid: boolean;
  warnings: string[];
}

export interface ProjectSnapshotLanguageInfo {
  name: string;
  fileCount: number;
  sampleFiles: string[];
}

export interface ProjectSnapshotDependencyInfo {
  npm?: {
    packageJson: string;
    dependencies: string[];
    devDependencies: string[];
    scripts: string[];
  };
  pip?: {
    requirements: string[];
  };
  poetry?: {
    pyproject: string;
    dependencies: string[];
    devDependencies: string[];
  };
}

export interface ProjectSnapshotTopDirectory {
  name: string;
  path: string;
  fileCount: number;
  directoryCount: number;
  sampleFiles: string[];
}

export interface ProjectSnapshot {
  version: string;
  generatedAt: string;
  workspaceRoot: string;
  summaryText: string;
  overview: {
    totalFiles: number;
    codeFiles: number;
    docFiles: number;
    configFiles: number;
  };
  languages: ProjectSnapshotLanguageInfo[];
  dependencies: ProjectSnapshotDependencyInfo;
  importantFiles: string[];
  configFiles: string[];
  topDirectories: ProjectSnapshotTopDirectory[];
}

export interface ProjectSnapshotResponse {
  snapshot: ProjectSnapshot;
  savedTo?: string;
}

class LocalServiceClient {
  private client: AxiosInstance;
  
  constructor(baseURL: string = LOCAL_SERVICE_URL) {
    this.client = axios.create({
      baseURL,
      timeout: 60000,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
  
  /**
   * 健康检查
   */
  async healthCheck(): Promise<{ status: string; workspaceRoot: string }> {
    const response = await this.client.get('/health');
    return response.data;
  }
  
  /**
   * 执行命令
   */
  async executeCommand(request: ExecRequest): Promise<ExecResponse> {
    try {
      const response = await this.client.post('/exec', request);
      return response.data;
    } catch (error: any) {
      // 提取更详细的错误信息
      if (error.response) {
        // 服务器返回了错误响应
        const status = error.response.status;
        const statusText = error.response.statusText;
        const data = error.response.data;
        const errorMessage = data?.message || data?.error || `Request failed with status code ${status}`;
        throw new Error(`${errorMessage} (${status} ${statusText})`);
      } else if (error.request) {
        // 请求已发送但没有收到响应
        throw new Error('无法连接到本地服务，请确保 local-service 正在运行');
      } else {
        // 其他错误
        throw new Error(error.message || '命令执行失败');
      }
    }
  }
  
  /**
   * 预览差异
   */
  async previewDiff(request: PreviewDiffRequest): Promise<PreviewDiffResponse> {
    const response = await this.client.post('/fs/preview-diff', request);
    return response.data;
  }
  
  /**
   * 应用差异
   */
  async applyDiff(request: ApplyDiffRequest): Promise<ApplyDiffResponse> {
    const response = await this.client.post('/fs/apply-diff', request);
    return response.data;
  }
  
  /**
   * 回滚
   */
  async rollback(request: RollbackRequest): Promise<RollbackResponse> {
    const response = await this.client.post('/fs/rollback', request);
    return response.data;
  }

  /**
   * AI 聊天（非流式，保留兼容性）
   */
  async chat(request: ChatRequest): Promise<ChatResponse> {
    const response = await this.client.post('/chat', request);
    return response.data;
  }

  /**
   * AI 聊天（流式，使用 SSE）
   * 返回一个异步生成器，产生不同类型的事件（文本块、工具调用完成等）
   */
  async *chatStream(
    request: ChatRequest,
    abortSignal?: AbortSignal
  ): AsyncGenerator<{ type: 'content' | 'tool_calls_completed' | 'error'; data: any }, void, unknown> {
    const response = await fetch(`${LOCAL_SERVICE_URL}/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(request),
      signal: abortSignal
    });

    if (!response.ok) {
      let errorMessage = 'Stream request failed';
      try {
        const error: any = await response.json();
        errorMessage = error.message || errorMessage;
      } catch (e: unknown) {
        // 忽略 JSON 解析错误
      }
      throw new Error(errorMessage);
    }

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    
    if (!reader) {
      throw new Error('Response body is not readable');
    }

    let buffer = '';

    try {
      while (true) {
        // 检查是否已取消
        if (abortSignal?.aborted) {
          reader.cancel();
          break;
        }

        const { done, value } = await reader.read();
        
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        
        // 处理 SSE 格式的数据
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.substring(6); // 移除 "data: " 前缀
            if (dataStr.trim() === '') continue;
            
            // 【根因定位】记录原始SSE数据（前10次）
            let rawLogCount = 0;
            if (typeof (globalThis as any).__rawSseLogCount === 'number') {
              rawLogCount = ++(globalThis as any).__rawSseLogCount;
            } else {
              rawLogCount = (globalThis as any).__rawSseLogCount = 1;
            }
            if (rawLogCount <= 10) {
              console.log('[LocalService] 【根因定位】收到原始SSE chunk', {
                logCount: rawLogCount,
                rawLine: line, // 完整的 "data: {...}" 行
                dataStr: dataStr, // JSON字符串部分
                dataStrLength: dataStr.length,
                dataStrPreview: dataStr.substring(0, 200)
              });
            }
            
            try {
              const data = JSON.parse(dataStr);
              
              // 【根因定位】记录解析后的数据（前10次）
              if (rawLogCount <= 10) {
                console.log('[LocalService] 【根因定位】解析后的数据对象', {
                  logCount: rawLogCount,
                  dataKeys: Object.keys(data),
                  hasContent: 'content' in data,
                  hasType: 'type' in data,
                  hasError: 'error' in data,
                  hasDone: 'done' in data,
                  contentType: 'content' in data ? typeof data.content : 'N/A',
                  contentValue: 'content' in data ? (typeof data.content === 'string' ? data.content.substring(0, 50) : String(data.content).substring(0, 50)) : 'N/A',
                  fullData: data
                });
              }
              
              if (data.error) {
                throw new Error(data.error);
              }
              
              if (data.done) {
                return; // 流式完成
              }
              
              // 处理工具调用完成事件
              if (data.type === 'tool_calls_completed') {
                yield {
                  type: 'tool_calls_completed' as const,
                  data: {
                    toolCalls: data.toolCalls || [],
                    responses: data.responses || []
                  }
                };
                continue;
              }
              
              // 处理文本内容
              if (data.content) {
                // 【根因定位】记录接收到的 data.content 的详细信息
                let contentValue = data.content;
                const contentType = typeof contentValue;
                
                // 【根因定位】记录每次接收到的 data.content（前几次）
                if (contentType !== 'string') {
                  console.error('[LocalService] ⚠️【根因定位】data.content 不是字符串！', {
                    type: contentType,
                    value: contentValue,
                    valuePreview: contentType === 'object' && contentValue !== null
                      ? (Array.isArray(contentValue) 
                          ? `[Array(${contentValue.length})]` 
                          : JSON.stringify(contentValue).substring(0, 200))
                      : String(contentValue).substring(0, 200),
                    isArray: Array.isArray(contentValue),
                    arrayLength: Array.isArray(contentValue) ? contentValue.length : undefined,
                    fullData: data,
                    dataStr: dataStr.substring(0, 200) // 记录原始 SSE 数据
                  });
                } else {
                  // 【根因定位】记录每次接收到的 data.content（放宽条件，记录前10次）
                  let logCount = 0;
                  if (typeof (globalThis as any).__localServiceLogCount === 'number') {
                    logCount = ++(globalThis as any).__localServiceLogCount;
                  } else {
                    logCount = (globalThis as any).__localServiceLogCount = 1;
                  }
                  // 放宽条件：记录前10次，确保能看到日志
                  if (logCount <= 10) {
                    console.log('[LocalService] 【根因定位】收到 data.content（字符串）', {
                      logCount,
                      contentType,
                      contentLength: contentValue.length,
                      contentPreview: contentValue.substring(0, 50),
                      dataStr: dataStr.substring(0, 200)
                    });
                  }
                }
                
                // 【业务修复】确保 contentValue 始终是字符串
                if (contentType !== 'string') {
                  // 如果是数组，尝试提取字符串元素或转换为 JSON
                  if (Array.isArray(contentValue)) {
                    // 如果数组包含字符串，拼接它们
                    const stringParts = contentValue.filter(item => typeof item === 'string');
                    if (stringParts.length > 0) {
                      contentValue = stringParts.join('');
                    } else {
                      // 如果数组包含对象，转换为 JSON
                      contentValue = JSON.stringify(contentValue, null, 2);
                    }
                  } else if (contentType === 'object' && contentValue !== null) {
                    // 如果是对象，尝试提取文本字段
                    const obj = contentValue as any;
                    if ('content' in obj && typeof obj.content === 'string') {
                      contentValue = obj.content;
                    } else if ('text' in obj && typeof obj.text === 'string') {
                      contentValue = obj.text;
                    } else if ('message' in obj && typeof obj.message === 'string') {
                      contentValue = obj.message;
                    } else {
                      contentValue = JSON.stringify(contentValue, null, 2);
                    }
                  } else {
                    contentValue = String(contentValue);
                  }
                }
                
                // 【业务修复】最终确保 contentValue 是字符串类型
                if (typeof contentValue !== 'string') {
                  contentValue = String(contentValue || '');
                }
                
                // 【业务修复】最终确保 contentValue 是字符串（在 yield 前最后一次检查）
                if (typeof contentValue !== 'string') {
                  console.error('[LocalService] ⚠️【业务修复】yield 前 contentValue 仍然不是字符串！强制转换', {
                    type: typeof contentValue,
                    value: contentValue,
                    valuePreview: typeof contentValue === 'object' && contentValue !== null
                      ? JSON.stringify(contentValue).substring(0, 200)
                      : String(contentValue).substring(0, 200)
                  });
                  // 如果是对象，尝试提取内容
                  if (typeof contentValue === 'object' && contentValue !== null) {
                    const obj = contentValue as any;
                    if ('content' in obj && typeof obj.content === 'string') {
                      contentValue = obj.content;
                    } else if ('text' in obj && typeof obj.text === 'string') {
                      contentValue = obj.text;
                    } else if ('message' in obj && typeof obj.message === 'string') {
                      contentValue = obj.message;
                    } else if ('data' in obj && typeof obj.data === 'string') {
                      contentValue = obj.data;
                    } else {
                      // 无法提取，使用空字符串而不是 [object Object]
                      console.error('[LocalService] ⚠️【业务修复】无法从对象中提取内容，使用空字符串');
                      contentValue = '';
                    }
                  } else {
                    contentValue = String(contentValue || '');
                  }
                }
                
                // 【业务修复】记录 yield 前的数据
                console.log('[LocalService] 【业务修复】准备 yield content 事件', {
                  contentType: typeof contentValue,
                  contentLength: typeof contentValue === 'string' ? contentValue.length : 0,
                  contentPreview: typeof contentValue === 'string' ? contentValue.substring(0, 50) : String(contentValue).substring(0, 50),
                  willYield: { type: 'content' as const, data: contentValue }
                });
                
                // 【业务修复】确保 yield 的数据结构正确
                const yieldData: string = typeof contentValue === 'string' ? contentValue : String(contentValue || '');
                yield { type: 'content' as const, data: yieldData };
                
                // 【业务修复】记录 yield 后的状态
                console.log('[LocalService] 【业务修复】已 yield content 事件');
              }
            } catch (e: unknown) {
              // 忽略 JSON 解析错误
            }
          }
        }
      }

      // 处理剩余的 buffer
      if (buffer.trim()) {
        const lines = buffer.split('\n');
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.substring(6);
            
            // 【根因定位】记录剩余buffer的原始SSE数据
            console.log('[LocalService] 【根因定位】处理剩余buffer的原始SSE chunk', {
              rawLine: line,
              dataStr: dataStr,
              dataStrLength: dataStr.length,
              dataStrPreview: dataStr.substring(0, 200)
            });
            
            try {
              const data = JSON.parse(dataStr);
              
              // 【根因定位】记录解析后的数据
              console.log('[LocalService] 【根因定位】剩余buffer解析后的数据对象', {
                dataKeys: Object.keys(data),
                hasContent: 'content' in data,
                contentType: 'content' in data ? typeof data.content : 'N/A',
                contentValue: 'content' in data ? (typeof data.content === 'string' ? data.content.substring(0, 50) : String(data.content).substring(0, 50)) : 'N/A',
                fullData: data
              });
              
              if (data.type === 'tool_calls_completed') {
                yield {
                  type: 'tool_calls_completed' as const,
                  data: {
                    toolCalls: data.toolCalls || [],
                    responses: data.responses || []
                  }
                };
                continue;
              }
              
              if (data.content) {
                // 【关键检查】确保 data.content 是字符串（处理剩余 buffer 时）
                let contentValue = data.content;
                const contentType = typeof contentValue;
                
                if (contentType !== 'string') {
                  console.error('[LocalService] ⚠️ data.content 不是字符串（剩余 buffer）！', {
                    type: contentType,
                    value: contentValue,
                    valuePreview: contentType === 'object' && contentValue !== null
                      ? (Array.isArray(contentValue) 
                          ? `[Array(${contentValue.length})]` 
                          : JSON.stringify(contentValue).substring(0, 200))
                      : String(contentValue).substring(0, 200),
                    fullData: data
                  });
                  
                  // 如果是数组，尝试提取字符串元素或转换为 JSON
                  if (Array.isArray(contentValue)) {
                    const stringParts = contentValue.filter(item => typeof item === 'string');
                    if (stringParts.length > 0) {
                      contentValue = stringParts.join('');
                    } else {
                      contentValue = JSON.stringify(contentValue, null, 2);
                    }
                  } else if (contentType === 'object' && contentValue !== null) {
                    const obj = contentValue as any;
                    if ('content' in obj && typeof obj.content === 'string') {
                      contentValue = obj.content;
                    } else if ('text' in obj && typeof obj.text === 'string') {
                      contentValue = obj.text;
                    } else if ('message' in obj && typeof obj.message === 'string') {
                      contentValue = obj.message;
                    } else {
                      contentValue = JSON.stringify(contentValue, null, 2);
                    }
                  } else {
                    contentValue = String(contentValue);
                  }
                }
                
                // 【业务修复】最终确保 contentValue 是字符串类型
                if (typeof contentValue !== 'string') {
                  contentValue = String(contentValue || '');
                }
                
                // 【业务修复】最终确保 contentValue 是字符串（在 yield 前最后一次检查）
                if (typeof contentValue !== 'string') {
                  console.error('[LocalService] ⚠️【业务修复】yield 前 contentValue 仍然不是字符串（剩余 buffer）！强制转换', {
                    type: typeof contentValue,
                    value: contentValue,
                    valuePreview: typeof contentValue === 'object' && contentValue !== null
                      ? JSON.stringify(contentValue).substring(0, 200)
                      : String(contentValue).substring(0, 200)
                  });
                  // 如果是对象，尝试提取内容
                  if (typeof contentValue === 'object' && contentValue !== null) {
                    const obj = contentValue as any;
                    if ('content' in obj && typeof obj.content === 'string') {
                      contentValue = obj.content;
                    } else if ('text' in obj && typeof obj.text === 'string') {
                      contentValue = obj.text;
                    } else if ('message' in obj && typeof obj.message === 'string') {
                      contentValue = obj.message;
                    } else if ('data' in obj && typeof obj.data === 'string') {
                      contentValue = obj.data;
                    } else {
                      // 无法提取，使用空字符串而不是 [object Object]
                      console.error('[LocalService] ⚠️【业务修复】无法从对象中提取内容（剩余 buffer），使用空字符串');
                      contentValue = '';
                    }
                  } else {
                    contentValue = String(contentValue || '');
                  }
                }
                
                // 【业务修复】记录 yield 前的数据（剩余 buffer）
                console.log('[LocalService] 【业务修复】准备 yield content 事件（剩余 buffer）', {
                  contentType: typeof contentValue,
                  contentLength: typeof contentValue === 'string' ? contentValue.length : 0,
                  contentPreview: typeof contentValue === 'string' ? contentValue.substring(0, 50) : String(contentValue).substring(0, 50)
                });
                
                // 【业务修复】确保 yield 的数据结构正确
                const yieldData: string = typeof contentValue === 'string' ? contentValue : String(contentValue || '');
                yield { type: 'content' as const, data: yieldData };
                
                console.log('[LocalService] 【业务修复】已 yield content 事件（剩余 buffer）');
              }
            } catch (e: unknown) {
              // 忽略解析错误
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * 检查 LLM 服务状态
   */
  async getLLMStatus(): Promise<LLMStatusResponse> {
    const response = await this.client.get('/llm/status');
    return response.data;
  }

  /**
   * 分析项目结构
   */
  async getProjectStructure(): Promise<ProjectStructure> {
    const response = await this.client.get('/fs/project-structure');
    return response.data;
  }

  /**
   * 获取路径建议
   */
  async suggestPath(request: SuggestPathRequest): Promise<SuggestPathResponse> {
    const response = await this.client.post('/fs/suggest-path', request);
    return response.data;
  }

  /**
   * 验证路径约定
   */
  async validatePath(request: ValidatePathRequest): Promise<ValidatePathResponse> {
    const response = await this.client.post('/fs/validate-path', request);
    return response.data;
  }

  /**
   * 生成项目快照
   */
  async generateProjectSnapshot(options: { save?: boolean; outputPath?: string; workspaceRoot?: string } = {}): Promise<ProjectSnapshotResponse> {
    const response = await this.client.post('/project/snapshot', options);
    return response.data;
  }

  /**
   * 获取配置
   */
  async getConfig(): Promise<{ config: any }> {
    const response = await this.client.get('/config');
    return response.data;
  }

  /**
   * 更新配置
   */
  async updateConfig(updates: Record<string, any>): Promise<void> {
    await this.client.post('/config', { updates });
  }

  /**
   * 检查 ChromaDB 状态
   */
  async checkChromaDBStatus(): Promise<{ available: boolean; error?: string }> {
    try {
      const response = await this.client.get('/config/chromadb/status');
      return response.data;
    } catch (error: any) {
      return { available: false, error: error.message };
    }
  }
}

export const localService = new LocalServiceClient();

