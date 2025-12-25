/**
 * Ollama LLM 客户端模块
 * 职责：调用本地 Ollama 服务进行 AI 问答
 */

import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { logger } from '../observability/logger';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  model?: string;
  stream?: boolean;
  temperature?: number;
  traceId?: string;
  tools?: Array<{
    type: 'function';
    function: {
      name: string;
      description: string;
      parameters: {
        type: 'object';
        properties: Record<string, any>;
        required: string[];
      };
    };
  }>;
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
  toolCalls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

export interface OllamaConfig {
  baseURL: string;
  defaultModel: string;
  timeout: number;
}

export class OllamaClient {
  private client: AxiosInstance;
  private config: OllamaConfig;

  constructor(config?: Partial<OllamaConfig>) {
    this.config = {
      baseURL: config?.baseURL || process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
      defaultModel: config?.defaultModel || process.env.OLLAMA_MODEL || 'qwen2.5:3b', // 默认使用 llama3.1:8b
      timeout: config?.timeout || 60000
    };

    this.client = axios.create({
      baseURL: this.config.baseURL,
      timeout: this.config.timeout,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  /**
   * 检查 Ollama 服务是否可用
   */
  async isAvailable(): Promise<boolean> {
    try {
      const response = await this.client.get('/api/tags');
      return response.status === 200;
    } catch (error) {
      return false;
    }
  }

  /**
   * 获取可用模型列表
   */
  async listModels(): Promise<string[]> {
    try {
      const response = await this.client.get('/api/tags');
      if (response.data && response.data.models) {
        return response.data.models.map((m: any) => m.name);
      }
      return [];
    } catch (error: any) {
      logger.error('local-service.llm', 'listModels.error', error.message || 'Unknown error');
      return [];
    }
  }

  /**
   * 发送聊天请求（非流式）
   */
  async chat(request: ChatRequest): Promise<ChatResponse> {
    const traceId = request.traceId || `chat-${Date.now()}`;
    const model = request.model || this.config.defaultModel;

    try {
      logger.info('local-service.llm', 'chat.start', `开始聊天请求，模型: ${model}`, {
        model,
        messageCount: request.messages.length
      }, traceId);

      // 转换消息格式为 Ollama 格式
      const ollamaMessages = request.messages.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      const response = await this.client.post('/api/chat', {
        model: model,
        messages: ollamaMessages,
        stream: false,
        options: {
          temperature: request.temperature || 0.7
        }
      });

      // 提取工具调用（如果存在）
      const toolCalls = response.data.message?.tool_calls?.map((tc: any) => ({
        id: tc.id || `call_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        type: 'function' as const,
        function: {
          name: tc.function?.name || '',
          arguments: typeof tc.function?.arguments === 'string' 
            ? tc.function.arguments 
            : JSON.stringify(tc.function?.arguments || {})
        }
      })) || undefined;

      const result: ChatResponse = {
        traceId,
        message: response.data.message?.content || '',
        model: response.data.model || model,
        done: response.data.done || true,
        totalDuration: response.data.total_duration,
        loadDuration: response.data.load_duration,
        promptEvalCount: response.data.prompt_eval_count,
        promptEvalDuration: response.data.prompt_eval_duration,
        evalCount: response.data.eval_count,
        evalDuration: response.data.eval_duration,
        toolCalls
      };

      if (toolCalls && toolCalls.length > 0) {
        logger.info('local-service.llm', 'chat.toolCalls', '检测到原生工具调用', {
          toolCallCount: toolCalls.length,
          tools: toolCalls.map((tc: any) => tc.function.name)
        }, traceId);
      }

      logger.info('local-service.llm', 'chat.end', `聊天请求完成`, {
        model: result.model,
        messageLength: result.message.length,
        evalCount: result.evalCount
      }, traceId);

      return result;
    } catch (error: any) {
      logger.error('local-service.llm', 'chat.error', error.message || 'Unknown error', {
        model,
        code: error.code
      }, traceId);

      // 如果 Ollama 服务不可用，返回友好的错误信息
      if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
        throw new Error(`Ollama 服务不可用，请确保 Ollama 已启动。默认地址: ${this.config.baseURL}`);
      }

      throw new Error(`LLM 调用失败: ${error.message}`);
    }
  }

  /**
   * 发送聊天请求（流式）
   * 返回一个异步生成器，逐个产生文本块
   */
  async *chatStream(request: ChatRequest): AsyncGenerator<string | { type: 'tool_calls'; toolCalls: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }> }, void, unknown> {
    const traceId = request.traceId || `chat-${Date.now()}`;
    const model = request.model || this.config.defaultModel;

    try {
      logger.info('local-service.llm', 'chatStream.start', `开始流式聊天请求，模型: ${model}`, {
        model,
        messageCount: request.messages.length
      }, traceId);

      // 转换消息格式为 Ollama 格式
      const ollamaMessages = request.messages.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      // 计算总上下文长度（粗略估算：1 token ≈ 4 字符）
      const totalContentLength = ollamaMessages.reduce((sum, msg) => sum + msg.content.length, 0);
      const estimatedTokens = Math.ceil(totalContentLength / 4);
      
      logger.info('local-service.llm', 'chatStream.context', `上下文长度检查`, {
        messageCount: ollamaMessages.length,
        totalContentLength,
        estimatedTokens
      }, traceId);

      // 构建请求体，如果提供了 tools 参数，则添加
      const requestBody: any = {
        model: model,
        messages: ollamaMessages,
        stream: true,  // 启用流式
        options: {
          temperature: request.temperature || 0.7,
          num_ctx: 65536  // 明确设置上下文长度（128K）
        }
      };

      // 如果提供了 tools 参数，添加到请求中（原生 Function Calling）
      if (request.tools && request.tools.length > 0) {
        requestBody.tools = request.tools;
        logger.info('local-service.llm', 'chatStream.tools', '使用原生 Function Calling', {
          toolCount: request.tools.length,
          tools: request.tools.map(t => t.function.name),
          toolsPreview: JSON.stringify(request.tools.slice(0, 2), null, 2).substring(0, 500)
        }, traceId);
      } else {
        logger.warn('local-service.llm', 'chatStream.noTools', '未提供工具定义，Function Calling 可能无法使用', {
          traceId
        });
      }

      // 使用流式请求
      let response: AxiosResponse;
      try {
        response = await this.client.post('/api/chat', requestBody, {
          responseType: 'stream',  // 接收流式响应
          validateStatus: () => true  // 不自动抛出错误，手动处理
        });
      } catch (requestError: any) {
        // 如果请求本身失败（非流式错误）
        if (requestError.response?.status === 500) {
          let errorMsg = 'Ollama 服务内部错误 (500)';
          let isMemoryError = false;
          let memoryDetails = '';
          
          const responseData = requestError.response?.data;
          if (responseData) {
            let errorText = '';
            try {
              const data = typeof responseData === 'string' ? JSON.parse(responseData) : responseData;
              errorText = data.error || JSON.stringify(data);
            } catch {
              errorText = String(responseData).slice(0, 500);
            }
            
            // 检测内存不足错误
            if (errorText && (
              errorText.includes('model requires more system memory') ||
              errorText.includes('more system memory') ||
              (errorText.includes('memory') && errorText.includes('available'))
            )) {
              isMemoryError = true;
              // 提取内存信息
              const memoryMatch = errorText.match(/requested="([^"]+)"\s+available="([^"]+)"/);
              if (memoryMatch) {
                memoryDetails = `\n请求内存: ${memoryMatch[1]}\n可用内存: ${memoryMatch[2]}`;
              }
              errorMsg = `❌ 模型内存不足`;
              errorMsg += memoryDetails;
              errorMsg += `\n\n解决方案：\n`;
              errorMsg += `1. 使用更小的模型（推荐）\n`;
              errorMsg += `   - 当前模型: ${model}\n`;
              errorMsg += `   - 建议使用: llama3.1:8b 或 qwen2.5:7b\n`;
              errorMsg += `   - 设置方法: 设置环境变量 OLLAMA_MODEL=llama3.1:8b\n`;
              errorMsg += `\n2. 释放系统内存\n`;
              errorMsg += `   - 关闭其他占用内存的程序\n`;
              errorMsg += `   - 重启 Ollama 服务\n`;
              errorMsg += `\n3. 增加系统内存或使用交换空间\n`;
              errorMsg += `\n4. 如果使用 GPU，配置更少的 GPU 层\n`;
              errorMsg += `   - 编辑模型 Modelfile，设置 num_gpu 参数\n`;
            } else {
              errorMsg += `: ${errorText}`;
              errorMsg += `\n可能原因：\n1. 上下文长度超限（当前估算 ${estimatedTokens} tokens）\n2. 模型加载失败\n3. Ollama 服务资源不足\n建议：检查 Ollama 日志，或尝试减少提示词长度`;
            }
          } else {
            errorMsg += `\n可能原因：\n1. 上下文长度超限（当前估算 ${estimatedTokens} tokens）\n2. 模型加载失败\n3. Ollama 服务资源不足\n建议：检查 Ollama 日志，或尝试减少提示词长度`;
          }
          throw new Error(errorMsg);
        }
        throw requestError;
      }

        // 检查响应状态码
      if (response.status >= 500) {
        // 对于流式响应，读取错误信息
        const errorChunks: Buffer[] = [];
        const errorPromise = new Promise<string>((resolve) => {
          response.data.on('data', (chunk: Buffer) => errorChunks.push(chunk));
          response.data.on('end', () => {
            const errorData = Buffer.concat(errorChunks).toString();
            let errorMsg = `Ollama 服务错误 (${response.status})`;
            let isMemoryError = false;
            let memoryDetails = '';
            
            try {
              const parsed = JSON.parse(errorData);
              const errorText = parsed.error || JSON.stringify(parsed);
              
              // 检测内存不足错误
              if (errorText && (
                errorText.includes('model requires more system memory') ||
                errorText.includes('more system memory') ||
                (errorText.includes('memory') && errorText.includes('available'))
              )) {
                isMemoryError = true;
                // 提取内存信息
                const memoryMatch = errorText.match(/requested="([^"]+)"\s+available="([^"]+)"/);
                if (memoryMatch) {
                  memoryDetails = `\n请求内存: ${memoryMatch[1]}\n可用内存: ${memoryMatch[2]}`;
                }
                errorMsg = `❌ 模型内存不足`;
                errorMsg += memoryDetails;
                errorMsg += `\n\n解决方案：\n`;
                errorMsg += `1. 使用更小的模型（推荐）\n`;
                errorMsg += `   - 当前模型: ${model}\n`;
                errorMsg += `   - 建议使用: llama3.1:8b 或 qwen2.5:7b\n`;
                errorMsg += `   - 设置方法: 设置环境变量 OLLAMA_MODEL=llama3.1:8b\n`;
                errorMsg += `\n2. 释放系统内存\n`;
                errorMsg += `   - 关闭其他占用内存的程序\n`;
                errorMsg += `   - 重启 Ollama 服务\n`;
                errorMsg += `\n3. 增加系统内存或使用交换空间\n`;
                errorMsg += `\n4. 如果使用 GPU，配置更少的 GPU 层\n`;
                errorMsg += `   - 编辑模型 Modelfile，设置 num_gpu 参数\n`;
              } else {
                errorMsg += `: ${errorText}`;
                errorMsg += `\n可能原因：\n1. 上下文长度超限（当前估算 ${estimatedTokens} tokens）\n2. 模型加载失败\n3. Ollama 服务资源不足\n建议：检查 Ollama 日志，或尝试减少提示词长度`;
              }
            } catch {
              // 尝试从原始文本中检测内存错误
              if (errorData.includes('model requires more system memory') || 
                  errorData.includes('more system memory')) {
                isMemoryError = true;
                const memoryMatch = errorData.match(/requested="([^"]+)"\s+available="([^"]+)"/);
                if (memoryMatch) {
                  memoryDetails = `\n请求内存: ${memoryMatch[1]}\n可用内存: ${memoryMatch[2]}`;
                }
                errorMsg = `❌ 模型内存不足`;
                errorMsg += memoryDetails;
                errorMsg += `\n\n解决方案：\n`;
                errorMsg += `1. 使用更小的模型（推荐）\n`;
                errorMsg += `   - 当前模型: ${model}\n`;
                errorMsg += `   - 建议使用: llama3.1:8b 或 qwen2.5:7b\n`;
                errorMsg += `   - 设置方法: 设置环境变量 OLLAMA_MODEL=llama3.1:8b\n`;
                errorMsg += `\n2. 释放系统内存\n`;
                errorMsg += `   - 关闭其他占用内存的程序\n`;
                errorMsg += `   - 重启 Ollama 服务\n`;
                errorMsg += `\n3. 增加系统内存或使用交换空间\n`;
              } else {
                errorMsg += `: ${errorData.slice(0, 200)}`;
                errorMsg += `\n可能原因：\n1. 上下文长度超限（当前估算 ${estimatedTokens} tokens）\n2. 模型加载失败\n3. Ollama 服务资源不足\n建议：检查 Ollama 日志，或尝试减少提示词长度`;
              }
            }
            resolve(errorMsg);
          });
          response.data.on('error', () => {
            resolve(`Ollama 流式响应错误 (${response.status})`);
          });
        });
        
        const errorMsg = await errorPromise;
        throw new Error(errorMsg);
      }

      // 处理流式数据
      const stream = response.data;
      let buffer = '';
      const contentQueue: string[] = [];
      let resolveNext: (() => void) | null = null;
      let streamError: Error | null = null;
      let done = false;
      let fullResponse = ''; // 收集完整响应内容
      let accumulatedToolCalls: Array<{
        id: string;
        type: 'function';
        function: {
          name: string;
          arguments: string;
        };
      }> = []; // 收集流式响应中的工具调用

      const signalNext = () => {
        if (resolveNext) {
          resolveNext();
          resolveNext = null;
        }
      };

      const pushContent = (content: string) => {
        contentQueue.push(content);
        fullResponse += content; // 累积完整响应
        signalNext();
      };

      const processLine = (line: string) => {
        if (!line.trim()) {
          return;
        }
        try {
          const data = JSON.parse(line);
          
          // 检测错误响应
          if (data.error) {
            const errorText = data.error;
            let errorMsg = 'Ollama 错误';
            let isMemoryError = false;
            let memoryDetails = '';
            
            // 检测内存不足错误
            if (errorText && (
              errorText.includes('model requires more system memory') ||
              errorText.includes('more system memory') ||
              (errorText.includes('memory') && errorText.includes('available'))
            )) {
              isMemoryError = true;
              // 提取内存信息
              const memoryMatch = errorText.match(/requested="([^"]+)"\s+available="([^"]+)"/);
              if (memoryMatch) {
                memoryDetails = `\n请求内存: ${memoryMatch[1]}\n可用内存: ${memoryMatch[2]}`;
              }
              errorMsg = `❌ 模型内存不足`;
              errorMsg += memoryDetails;
              errorMsg += `\n\n解决方案：\n`;
              errorMsg += `1. 使用更小的模型（推荐）\n`;
              errorMsg += `   - 当前模型: ${model}\n`;
              errorMsg += `   - 建议使用: llama3.1:8b 或 qwen2.5:7b\n`;
              errorMsg += `   - 设置方法: 设置环境变量 OLLAMA_MODEL=llama3.1:8b\n`;
              errorMsg += `\n2. 释放系统内存\n`;
              errorMsg += `   - 关闭其他占用内存的程序\n`;
              errorMsg += `   - 重启 Ollama 服务\n`;
              errorMsg += `\n3. 增加系统内存或使用交换空间\n`;
              errorMsg += `\n4. 如果使用 GPU，配置更少的 GPU 层\n`;
              errorMsg += `   - 编辑模型 Modelfile，设置 num_gpu 参数\n`;
            } else {
              errorMsg = `Ollama 错误: ${errorText}`;
            }
            
            streamError = new Error(errorMsg);
            done = true;
            signalNext();
            return;
          }
          
          // 检查是否有工具调用（原生 Function Calling）
          // 注意：Ollama 的 tool_calls 可能在流式响应的任何一条消息中出现，也可能只在最后一条（done: true）出现
          if (data.message?.tool_calls && Array.isArray(data.message.tool_calls)) {
            logger.info('local-service.llm', 'chatStream.toolCalls.detected', '检测到原生工具调用', {
              toolCallCount: data.message.tool_calls.length,
              tools: data.message.tool_calls.map((tc: any) => tc.function?.name || 'unknown'),
              done: data.done,
              traceId
            });
            
            for (const tc of data.message.tool_calls) {
              const toolCall = {
                id: tc.id || `call_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
                type: 'function' as const,
                function: {
                  name: tc.function?.name || '',
                  arguments: typeof tc.function?.arguments === 'string' 
                    ? tc.function.arguments 
                    : JSON.stringify(tc.function?.arguments || {})
                }
              };
              // 避免重复添加相同的工具调用
              if (!accumulatedToolCalls.find(existing => existing.id === toolCall.id)) {
                accumulatedToolCalls.push(toolCall);
                logger.info('local-service.llm', 'chatStream.toolCall.added', '添加工具调用到累积列表', {
                  toolName: toolCall.function.name,
                  toolCallId: toolCall.id,
                  arguments: toolCall.function.arguments.substring(0, 100),
                  traceId
                });
              }
            }
          }
          
          // 如果这是最后一条消息（done: true），检查是否有工具调用但未在 message.tool_calls 中
          // 某些 Ollama 版本可能在顶层返回 tool_calls
          if (data.done && data.tool_calls && Array.isArray(data.tool_calls)) {
            logger.info('local-service.llm', 'chatStream.toolCalls.topLevel', '在顶层检测到工具调用', {
              toolCallCount: data.tool_calls.length,
              tools: data.tool_calls.map((tc: any) => tc.function?.name || 'unknown'),
              traceId
            });
            
            for (const tc of data.tool_calls) {
              const toolCall = {
                id: tc.id || `call_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
                type: 'function' as const,
                function: {
                  name: tc.function?.name || '',
                  arguments: typeof tc.function?.arguments === 'string' 
                    ? tc.function.arguments 
                    : JSON.stringify(tc.function?.arguments || {})
                }
              };
              if (!accumulatedToolCalls.find(existing => existing.id === toolCall.id)) {
                accumulatedToolCalls.push(toolCall);
                logger.info('local-service.llm', 'chatStream.toolCall.added.topLevel', '从顶层添加工具调用', {
                  toolName: toolCall.function.name,
                  toolCallId: toolCall.id,
                  traceId
                });
              }
            }
          }
          
          if (data.message && data.message.content) {
            // 【关键检查】确保 data.message.content 是字符串
            let contentValue = data.message.content;
            const contentType = typeof contentValue;
            
            // 【根因定位】记录每次接收到的 content 的详细信息
            if (contentType !== 'string') {
              console.error('[Ollama] ⚠️【根因定位】data.message.content 不是字符串！', {
                type: contentType,
                value: contentValue,
                valuePreview: contentType === 'object' && contentValue !== null 
                  ? JSON.stringify(contentValue).substring(0, 200) 
                  : String(contentValue).substring(0, 200),
                isArray: Array.isArray(contentValue),
                arrayLength: Array.isArray(contentValue) ? contentValue.length : undefined,
                dataMessage: data.message,
                fullData: data
              });
              
              // 尝试转换为字符串
              if (contentType === 'object' && contentValue !== null) {
                // 如果是对象，尝试提取文本字段
                if ('content' in contentValue && typeof contentValue.content === 'string') {
                  contentValue = contentValue.content;
                } else if ('text' in contentValue && typeof contentValue.text === 'string') {
                  contentValue = contentValue.text;
                } else if ('message' in contentValue && typeof contentValue.message === 'string') {
                  contentValue = contentValue.message;
                } else {
                  contentValue = JSON.stringify(contentValue, null, 2);
                }
              } else {
                contentValue = String(contentValue);
              }
            }
            
            // 【根因定位】记录每次 pushContent 的内容（前几次）
            if (contentQueue.length < 3) {
              // console.log('[Ollama] 【根因定位】pushContent 调用', {
              //   contentValueType: typeof contentValue,
              //   contentValueLength: contentValue.length,
              //   contentValuePreview: contentValue.substring(0, 50),
              //   contentQueueLength: contentQueue.length,
              //   traceId
              // });
            }
            
            pushContent(contentValue);
          }
          if (data.done) {
            done = true;
            logger.info('local-service.llm', 'chatStream.end', `流式聊天请求完成`, {
              model: data.model || model,
              evalCount: data.eval_count
            }, traceId);
            // 输出完整响应内容，方便分析提示词效果
            logger.info('local-service.llm', 'chatStream.fullResponse', `完整响应内容`, {
              model: data.model || model,
              responseLength: fullResponse.length,
              fullResponse: fullResponse
            }, traceId);
            signalNext();
          }
        } catch (e) {
          // 忽略 JSON 解析错误（可能是部分数据）
        }
      };

      const completion = new Promise<void>((resolve, reject) => {
        stream.on('data', (chunk: Buffer) => {
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          lines.forEach(processLine);
        });

        stream.on('end', () => {
          if (buffer.trim()) {
            processLine(buffer);
            buffer = '';
          }
          done = true;
          signalNext();
          resolve();
        });

        stream.on('error', (error: Error) => {
          streamError = error;
          done = true;
          signalNext();
          reject(error);
        });
      });

      while (true) {
        if (contentQueue.length > 0) {
          const content = contentQueue.shift();
          if (content !== undefined) {
            // 【根因定位】记录每次 yield 的内容（前几次）
            if (typeof content !== 'string') {
              console.error('[Ollama] ⚠️【根因定位】yield 的内容不是字符串！', {
                contentType: typeof content,
                contentValue: content,
                contentPreview: typeof content === 'object' && content !== null
                  ? JSON.stringify(content).substring(0, 200)
                  : String(content).substring(0, 200),
                traceId
              });
            } else if (content.length < 100) {
              // 只记录短内容，避免日志过多
              // console.log('[Ollama] 【根因定位】yield 内容', {
              //   contentLength: content.length,
              //   contentPreview: content,
              //   traceId
              // });
            }
            yield content;
            continue;
          }
        }

        if (streamError) {
          throw streamError;
        }

        if (done) {
          break;
        }

        await new Promise<void>((resolve) => {
          resolveNext = resolve;
        });
      }

      await completion.catch((error) => {
        throw error instanceof Error ? error : new Error(String(error));
      });

      // 流式响应完成后，如果有工具调用，返回它们
      if (accumulatedToolCalls.length > 0) {
        logger.info('local-service.llm', 'chatStream.toolCalls.returning', '返回累积的工具调用', {
          toolCallCount: accumulatedToolCalls.length,
          tools: accumulatedToolCalls.map(tc => tc.function.name),
          traceId
        });
        yield { type: 'tool_calls' as const, toolCalls: accumulatedToolCalls };
      }
    } catch (error: any) {
      const errorDetails: any = {
        model,
        code: error.code,
        status: error.response?.status,
        statusText: error.response?.statusText,
        responseData: error.response?.data
      };

      logger.error('local-service.llm', 'chatStream.error', error.message || 'Unknown error', errorDetails, traceId);

      if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
        throw new Error(`Ollama 服务不可用，请确保 Ollama 已启动。默认地址: ${this.config.baseURL}`);
      }

      // 处理 500 错误
      if (error.response?.status === 500) {
        const responseData = error.response?.data;
        let errorMessage = `Ollama 服务内部错误 (500)`;
        let isMemoryError = false;
        let memoryDetails = '';
        
        // 尝试从响应中提取错误信息
        if (responseData) {
          let errorText = '';
          if (typeof responseData === 'string') {
            try {
              const parsed = JSON.parse(responseData);
              errorText = parsed.error || responseData;
            } catch {
              errorText = responseData.slice(0, 500);
            }
          } else if (responseData.error) {
            errorText = responseData.error;
          }
          
          // 检测内存不足错误
          if (errorText && (
            errorText.includes('model requires more system memory') ||
            errorText.includes('more system memory') ||
            errorText.includes('memory') && errorText.includes('available')
          )) {
            isMemoryError = true;
            // 提取内存信息
            const memoryMatch = errorText.match(/requested="([^"]+)"\s+available="([^"]+)"/);
            if (memoryMatch) {
              memoryDetails = `\n请求内存: ${memoryMatch[1]}\n可用内存: ${memoryMatch[2]}`;
            }
            errorMessage = `❌ 模型内存不足`;
            errorMessage += memoryDetails;
            errorMessage += `\n\n解决方案：\n`;
            errorMessage += `1. 使用更小的模型（推荐）\n`;
            errorMessage += `   - 当前默认模型: ${model}\n`;
            errorMessage += `   - 建议使用: llama3.1:8b 或 qwen2.5:7b\n`;
            errorMessage += `   - 设置方法: 设置环境变量 OLLAMA_MODEL=llama3.1:8b\n`;
            errorMessage += `\n2. 释放系统内存\n`;
            errorMessage += `   - 关闭其他占用内存的程序\n`;
            errorMessage += `   - 重启 Ollama 服务\n`;
            errorMessage += `\n3. 增加系统内存或使用交换空间\n`;
            errorMessage += `\n4. 如果使用 GPU，配置更少的 GPU 层\n`;
            errorMessage += `   - 编辑模型 Modelfile，设置 num_gpu 参数\n`;
          } else {
            errorMessage += `: ${errorText}`;
            errorMessage += `\n可能原因：\n1. 上下文长度超限（提示词过长）\n2. 模型加载失败\n3. Ollama 服务资源不足\n建议：检查 Ollama 日志，或尝试减少提示词长度`;
          }
        } else {
          errorMessage += `\n可能原因：\n1. 上下文长度超限（提示词过长）\n2. 模型加载失败\n3. Ollama 服务资源不足\n建议：检查 Ollama 日志，或尝试减少提示词长度`;
        }
        
        throw new Error(errorMessage);
      }

      // 处理其他 HTTP 错误
      if (error.response?.status) {
        throw new Error(`Ollama API 错误 (${error.response.status}): ${error.response.statusText || error.message}`);
      }

      throw new Error(`LLM 流式调用失败: ${error.message}`);
    }
  }
}

// 导出单例（延迟初始化，由 server.ts 管理）
let _ollamaClientInstance: OllamaClient | null = null;

export function getOllamaClient(config?: Partial<OllamaConfig>): OllamaClient {
  if (!_ollamaClientInstance || config) {
    _ollamaClientInstance = new OllamaClient(config);
  }
  return _ollamaClientInstance;
}

// 为了向后兼容，导出默认实例（但建议使用 getOllamaClient）
export const ollamaClient = getOllamaClient();

