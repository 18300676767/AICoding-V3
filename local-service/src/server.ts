/**
 * 本地服务 HTTP 服务器
 * 提供 exec 和 fs 接口
 */

import cors from 'cors';
import express, { Request, Response } from 'express';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { config } from './config';
import { ExecRequest, executeCommand } from './modules/executor/executor';
import { ApplyDiffRequest, PreviewDiffRequest, RollbackRequest, applyDiff, previewDiff, rollback } from './modules/fs/fs';
import { analyzeProjectStructure, inferFileType, suggestPath, validatePathConvention } from './modules/fs/pathHelper';
import { IntentType, intentDetector } from './modules/intent/intentDetector';
import { ChatMessage, ChatRequest, OllamaClient, getOllamaClient } from './modules/llm/ollama';
import { logger } from './modules/observability/logger';
import { generateProjectSnapshot, loadProjectSnapshot, loadEnvSnapshot, saveProjectSnapshot } from './modules/project/snapshot';
import { promptManager } from './modules/prompt/promptManager';
import { ConfigManager } from './modules/config/configManager';
import { registerBuiltinTools } from './modules/tools/builtin';
import { toolRegistry } from './modules/tools/registry';
import { ToolContext } from './modules/tools/types';
import { OllamaFunctionCallingAdapter, toolCallOrchestrator } from './modules/llm/functionCalling';
import { ToolCall } from './modules/llm/functionCalling/types';

const app = express();
const PORT = config.port;

// 注册内置工具（文件读取、列表、搜索等）
registerBuiltinTools();
logger.info('local-service', 'tools.registered', '内置工具已注册');

// 中间件
app.use(cors());
app.use(express.json());

const WORKSPACE_ROOT = config.workspaceRoot;

// 初始化配置管理器
const configManager = new ConfigManager(WORKSPACE_ROOT);
let serviceConfig: any = null;

// 初始化 Ollama 客户端（使用配置）
let ollamaClient: OllamaClient;

async function initializeServices() {
  try {
    const config = await configManager.load();
    serviceConfig = config;

    // 初始化 Ollama 客户端
    ollamaClient = getOllamaClient({
      baseURL: config.ollama.baseURL,
      defaultModel: config.ollama.defaultModel,
      timeout: config.ollama.timeout
    });

    logger.info('local-service', 'config.loaded', '配置已加载', {
      ollamaURL: config.ollama.baseURL,
      chromadbEnabled: config.chromadb.enabled
    });
  } catch (err: any) {
    logger.warn('local-service', 'config.load.failed', '配置加载失败，使用默认配置', { error: err.message });
    // 使用默认配置
    ollamaClient = getOllamaClient();
  }
}

// 启动时初始化
initializeServices();

async function resolveWorkspaceRoot(requestedRoot?: string): Promise<{ root: string; valid: boolean }> {
  if (requestedRoot && requestedRoot.trim()) {
    const candidate = path.resolve(requestedRoot);
    try {
      const stat = await fsPromises.stat(candidate);
      if (stat.isDirectory()) {
        return { root: candidate, valid: true };
      }
    } catch {
      return { root: candidate, valid: false };
    }
  }
  return { root: WORKSPACE_ROOT, valid: true };
}

// 用户可选提供的文件上下文（用于严格 CodeGen/Modify 防幻想）
interface ProvidedFileContext {
  path: string;
  content: string;
  mtime?: string;
  hash?: string;
}

const MAX_FILE_CONTENT_LENGTH = 12000; // 每个文件注入到提示词的最大字符数，防止爆上下文

function normalizeProvidedFiles(input: any): ProvidedFileContext[] {
  if (!Array.isArray(input)) return [];
  const result: ProvidedFileContext[] = [];
  for (const item of input) {
    const path = typeof item?.path === 'string' ? item.path.trim() : '';
    const content = typeof item?.content === 'string' ? item.content : '';
    if (!path || !content) continue;
    const mtime = typeof item?.mtime === 'string' ? item.mtime : undefined;
    const hash = typeof item?.hash === 'string' ? item.hash : undefined;
    result.push({ path, content, mtime, hash });
  }
  return result;
}

function buildFilesContext(files: ProvidedFileContext[]): string {
  if (!files.length) return '';
  let ctx = '\n\n## 已提供的文件内容（仅以下文件允许修改，如需其他文件请先读取再改）\n';
  for (const file of files) {
    const truncated = file.content.length > MAX_FILE_CONTENT_LENGTH;
    const contentToUse = truncated ? file.content.slice(0, MAX_FILE_CONTENT_LENGTH) : file.content;
    const metaParts: string[] = [];
    if (file.mtime) metaParts.push(`mtime=${file.mtime}`);
    if (file.hash) metaParts.push(`hash=${file.hash}`);
    const meta = metaParts.length ? `（${metaParts.join('，')}）` : '';
    ctx += `\n### ${file.path}${meta}\n`;
    ctx += '```\n';
    ctx += contentToUse;
    if (truncated) {
      ctx += `\n... [截断，原长度 ${file.content.length} 字符]`;
    }
    ctx += '\n```\n';
  }
  return ctx;
}

// 健康检查
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', workspaceRoot: WORKSPACE_ROOT });
});

// 执行命令
app.post('/exec', async (req: Request, res: Response) => {
  try {
    const request: ExecRequest = req.body;
    const response = await executeCommand(request, WORKSPACE_ROOT);
    res.json(response);
  } catch (error: any) {
    if (error.code) {
      // 标准错误响应
      const statusCode = getStatusCode(error.code);
      res.status(statusCode).json(error);
    } else {
      res.status(500).json({
        traceId: req.body.traceId || 'unknown',
        code: 'InternalError',
        message: error.message || 'Unknown error'
      });
    }
  }
});

// 预览差异
app.post('/fs/preview-diff', async (req: Request, res: Response) => {
  try {
    const request: PreviewDiffRequest = req.body;
    const response = await previewDiff(request, WORKSPACE_ROOT);
    res.json(response);
  } catch (error: any) {
    res.status(500).json({
      traceId: req.body.traceId || 'unknown',
      code: 'InternalError',
      message: error.message || 'Unknown error'
    });
  }
});

// 应用差异
app.post('/fs/apply-diff', async (req: Request, res: Response) => {
  try {
    const request: ApplyDiffRequest = req.body;
    const { root: effectiveRoot, valid } = await resolveWorkspaceRoot(request.workspaceRoot);
    
    if (!valid) {
      logger.warn('local-service', 'applyDiff.workspace.invalid', '工作区路径无效', {
        traceId: request.traceId,
        requestedRoot: request.workspaceRoot,
        effectiveRoot
      });
      return res.status(400).json({
        traceId: request.traceId || 'unknown',
        code: 'WorkspaceNotAccessible',
        message: `Workspace root not accessible: ${effectiveRoot}`,
        applied: [],
        conflicts: [`工作区路径无效: ${effectiveRoot}`],
        warnings: []
      });
    }
    
    logger.info('local-service', 'applyDiff.workspace.resolved', '工作区路径已解析', {
      traceId: request.traceId,
      effectiveRoot,
      requestedRoot: request.workspaceRoot,
      changesCount: request.changes?.length || 0
    });
    
    const response = await applyDiff(request, effectiveRoot);
    
    // 验证所有已应用的文件是否真的存在
    // 优先使用 appliedFile.fullPath（fs.ts 中使用的路径），如果没有则使用前端路径
    const verificationResults: Array<{ path: string; exists: boolean; error?: string; fullPath?: string; backendPath?: string }> = [];
    for (const appliedFile of response.applied) {
      // 优先使用后端返回的 fullPath，确保路径一致性
      const backendFullPath = appliedFile.fullPath;
      const frontendFullPath = path.resolve(effectiveRoot, appliedFile.path);
      const verifyPath = backendFullPath || frontendFullPath;
      
      logger.info('local-service', 'applyDiff.verification.start', '开始验证文件', {
        traceId: request.traceId,
        relativePath: appliedFile.path,
        effectiveRoot,
        backendFullPath: backendFullPath || 'N/A',
        frontendFullPath,
        verifyPath,
        normalized: path.normalize(verifyPath),
        pathMatch: backendFullPath ? path.normalize(backendFullPath) === path.normalize(frontendFullPath) : 'N/A'
      });
      
      try {
        await fsPromises.access(verifyPath);
        const stats = await fsPromises.stat(verifyPath);
        const exists = stats.isFile();
        
        verificationResults.push({
          path: appliedFile.path,
          exists,
          fullPath: verifyPath,
          backendPath: backendFullPath
        });
        
        // 确保 fullPath 已设置
        if (!appliedFile.fullPath) {
          appliedFile.fullPath = verifyPath;
        }
        
        logger.info('local-service', 'applyDiff.verification.success', '文件验证通过', {
          traceId: request.traceId,
          path: appliedFile.path,
          fullPath: verifyPath,
          exists,
          isFile: stats.isFile(),
          isDirectory: stats.isDirectory(),
          size: stats.size
        });
      } catch (verifyError: any) {
        verificationResults.push({
          path: appliedFile.path,
          exists: false,
          error: verifyError.message,
          fullPath: verifyPath,
          backendPath: backendFullPath
        });
        logger.error('local-service', 'applyDiff.verification.failed', '文件验证失败', {
          traceId: request.traceId,
          path: appliedFile.path,
          backendFullPath: backendFullPath || 'N/A',
          frontendFullPath,
          verifyPath,
          effectiveRoot,
          error: verifyError.message,
          code: verifyError.code,
          errno: verifyError.errno,
          stack: verifyError.stack
        });
      }
    }
    
    // 如果有验证失败的文件，这是严重错误，不应该返回成功
    const failedVerifications = verificationResults.filter(r => !r.exists);
    if (failedVerifications.length > 0) {
      const errorDetails = failedVerifications.map(f => {
        const pathInfo = f.backendPath 
          ? `${f.path} (后端路径: ${f.backendPath}, 前端路径: ${path.resolve(effectiveRoot, f.path)})`
          : `${f.path} (验证路径: ${f.fullPath})`;
        return `${pathInfo} - ${f.error || '文件不存在'}`;
      }).join('; ');
      
      const errorMsg = `文件验证失败：${failedVerifications.length} 个文件后端报告已创建，但最终验证失败: ${errorDetails}`;
      
      logger.error('local-service', 'applyDiff.verification.failed', errorMsg, {
        traceId: request.traceId,
        failedFiles: failedVerifications.map(f => ({ 
          path: f.path, 
          error: f.error,
          backendPath: f.backendPath,
          frontendPath: path.resolve(effectiveRoot, f.path),
          verifyPath: f.fullPath
        })),
        appliedCount: response.applied.length,
        failedCount: failedVerifications.length,
        effectiveRoot
      });
      
      // 将验证失败的文件从 applied 中移除（这是关键修复）
      const originalAppliedCount = response.applied.length;
      response.applied = response.applied.filter(applied => 
        !failedVerifications.some(failed => failed.path === applied.path)
      );
      
      logger.warn('local-service', 'applyDiff.verification.removed', '从 applied 中移除验证失败的文件', {
        traceId: request.traceId,
        originalAppliedCount,
        remainingAppliedCount: response.applied.length,
        removedCount: originalAppliedCount - response.applied.length
      });
      
      // 添加到 conflicts（而不是 warnings），因为这是严重错误
      response.conflicts.push(errorMsg);
      
      // 同时添加到 warnings 以便前端显示
      response.warnings.push(`严重：${errorMsg}`);
    }
    
    logger.info('local-service', 'applyDiff.completed', '文件操作完成', {
      traceId: request.traceId,
      appliedCount: response.applied.length,
      conflictsCount: response.conflicts.length,
      warningsCount: response.warnings.length,
      snapshotId: response.snapshotId,
      verificationResults: verificationResults.map(r => ({ path: r.path, exists: r.exists }))
    });
    
    res.json(response);
  } catch (error: any) {
    logger.error('local-service', 'applyDiff.error', '应用差异失败', {
      traceId: req.body.traceId,
      error: error.message
    });
    res.status(500).json({
      traceId: req.body.traceId || 'unknown',
      code: 'InternalError',
      message: error.message || 'Unknown error'
    });
  }
});

// 回滚
app.post('/fs/rollback', async (req: Request, res: Response) => {
  try {
    const request: RollbackRequest = req.body;
    const response = await rollback(request, WORKSPACE_ROOT);
    res.json(response);
  } catch (error: any) {
    res.status(500).json({
      traceId: req.body.traceId || 'unknown',
      code: 'InternalError',
      message: error.message || 'Unknown error'
    });
  }
});

// AI 聊天接口（非流式，保留兼容性）
app.post('/chat', async (req: Request, res: Response) => {
  const requestTraceId = req.body.traceId || `chat-${Date.now()}`;
  const startTime = Date.now();
  
  try {
    logger.info('local-service', 'chat.request.start', '收到非流式聊天请求', {
      traceId: requestTraceId,
      messageLength: req.body.message?.length || 0,
      hasHistory: !!req.body.history,
      historyLength: Array.isArray(req.body.history) ? req.body.history.length : 0,
      model: req.body.model,
      prompt: req.body.prompt || req.body.mode,
      requestedWorkspaceRoot: req.body.workspaceRoot
    });

    const { message, history, model, traceId, prompt: promptKey, mode, workspaceRoot: requestedRoot, openFiles } = req.body;
    const { root: effectiveRoot, valid } = await resolveWorkspaceRoot(requestedRoot);
    if (!valid) {
      logger.warn('local-service', 'chat.workspace.invalid', '工作区路径无效', {
        traceId: requestTraceId,
        requestedRoot,
        effectiveRoot
      });
      return res.status(400).json({
        traceId: traceId || 'unknown',
        code: 'WorkspaceNotAccessible',
        message: `Workspace root not accessible: ${effectiveRoot}`
      });
    }

    if (!message) {
      logger.warn('local-service', 'chat.message.missing', '消息内容为空', {
        traceId: requestTraceId
      });
      return res.status(400).json({
        traceId: traceId || 'unknown',
        code: 'BadRequest',
        message: 'message is required'
      });
    }

    logger.info('local-service', 'chat.workspace.resolved', '工作区路径已解析', {
      traceId: requestTraceId,
      effectiveRoot,
      requestedRoot,
      openFilesCount: openFiles?.length || 0
    });

    const providedFiles = normalizeProvidedFiles(req.body.files);

    const messages: ChatMessage[] = [];
    // 意图识别
    const intentResult = intentDetector.detect(message);
    logger.info('local-service', 'intent.detected', `检测到意图: ${intentResult.type}`, {
      traceId: requestTraceId,
      intent: intentResult.type,
      confidence: intentResult.confidence,
      reason: intentResult.reason,
      messagePreview: message.slice(0, 100)
    });

    const requiresCodeOutput = intentDetector.requiresCodeOutput(intentResult.type);
    if (requiresCodeOutput && providedFiles.length === 0) {
      logger.warn('local-service', 'chat.context.missing', 'CodeGen/Modify 缺少文件上下文，拒绝生成', {
        traceId: requestTraceId,
        intent: intentResult.type,
        messagePreview: message.slice(0, 80)
      });
      return res.status(400).json({
        traceId: traceId || 'unknown',
        code: 'MissingContext',
        message: 'CodeGen/Modify 请求需要提供 files 数组（[{ path, content, mtime?, hash? }]），请先读取相关文件后再生成修改。'
      });
    }

    // 准备工具定义（用于原生 Function Calling）- 在 try 块外定义，确保作用域覆盖整个函数
    const adapter = new OllamaFunctionCallingAdapter();
    const tools = toolRegistry.getExposedTools(); // 只获取暴露给 LLM 的工具
    const toolsDefinition = adapter.convertTools(tools); // 转换为结构化格式
    
    // 读取提示词
    const promptId = promptKey || mode || 'default';
    try {
      logger.info('local-service', 'chat.prompt.loading', '加载提示词', {
        traceId: requestTraceId,
        promptId
      });

      const systemPrompt = promptManager.getPrompt(promptId);
      // 增强系统提示词，添加工作区信息和意图约束
      let enhancedPrompt = systemPrompt.content;
      const basePromptLength = enhancedPrompt.length;
      
      // 注意：不再将工具说明添加到提示词中，而是通过 API 的 tools 参数传递
      // 这样可以启用 Ollama 的原生 Function Calling
      
      if (effectiveRoot) {
        const workspaceContext = await buildWorkspaceContext(effectiveRoot, openFiles);
        enhancedPrompt += workspaceContext;
        logger.info('local-service', 'chat.context.workspace', '工作区上下文已添加', {
          traceId: requestTraceId,
          contextLength: workspaceContext.length
        });
      }
      
      // 根据意图添加约束
      const intentConstraint = buildIntentConstraint(intentResult.type);
      enhancedPrompt += intentConstraint;
      
      // 添加用户画像上下文（动态调整提示词）
      const { userProfileManager } = await import('./modules/user/profile');
      const userProfile = userProfileManager.getUserProfile(effectiveRoot);
      const userProfileContext = userProfileManager.toPromptContext(userProfile);
      if (userProfileContext) {
        enhancedPrompt += '\n\n## 用户画像与偏好\n';
        enhancedPrompt += userProfileContext;
        enhancedPrompt += '\n\n请根据用户的沟通风格、工作方法和偏好，调整你的回答方式和深度。';
      }
      
      // 如果 LLM 建议了方法论，添加到提示词中
      if ((intentResult as any).methodology) {
        const methodology = (intentResult as any).methodology;
        enhancedPrompt += `\n\n## 建议使用的方法论: ${methodology}\n`;
        if (methodology === 'PDCA') {
          enhancedPrompt += '请按照 Plan（计划）→ Do（执行）→ Check（检查）→ Act（改进）的流程组织你的分析和回答。\n';
        } else if (methodology === '5W2H') {
          enhancedPrompt += '请使用 5W2H 方法（What/Why/Who/When/Where/How/How much）结构化你的分析和回答。\n';
        } else if (methodology === 'Agile') {
          enhancedPrompt += '请使用 Agile 方法（用户故事、冲刺、迭代、回顾）组织你的分析和回答。\n';
        } else if (methodology === 'Waterfall') {
          enhancedPrompt += '请使用 Waterfall 方法（需求分析、设计、编码、测试、维护）组织你的分析和回答。\n';
        } else if (methodology === 'custom') {
          enhancedPrompt += '请根据用户的需求和偏好，组织你的分析和回答。\n';
        }
      }
      
      logger.info('local-service', 'chat.prompt.enhanced', '提示词已增强', {
        traceId: requestTraceId,
        baseLength: basePromptLength,
        enhancedLength: enhancedPrompt.length,
        intent: intentResult.type
      });
      logger.debug('local-service', 'chat.prompt.full', '系统提示词（含工作区与意图约束）', {
        traceId: requestTraceId,
        enhancedPrompt
      });
      
      messages.push({
        role: systemPrompt.role,
        content: enhancedPrompt
      });

      // 注入已提供的文件内容，确保模型基于真实上下文生成
      if (providedFiles.length > 0) {
        const filesContext = buildFilesContext(providedFiles);
        messages.push({
          role: 'system',
          content: filesContext
        });
      }
    } catch (promptError: any) {
      logger.error('local-service', 'prompt.error', promptError.message || 'Unknown prompt', {
        traceId: requestTraceId,
        promptId,
        error: promptError.message,
        stack: promptError.stack
      });
      return res.status(400).json({
        traceId: traceId || 'unknown',
        code: 'PromptNotFound',
        message: promptError.message || 'Prompt not found'
      });
    }

    // 添加历史消息
    if (history && Array.isArray(history)) {
      history.forEach((h: any) => {
        if (h.role && h.content) {
          messages.push({
            role: h.role as 'user' | 'assistant',
            content: h.content
          });
        }
      });
    }

    // 添加当前消息
    messages.push({
      role: 'user',
      content: message
    });

    const chatRequest: ChatRequest = {
      messages,
      model: model || undefined,
      stream: false,
      traceId: requestTraceId,
      tools: toolsDefinition.length > 0 ? toolsDefinition : undefined // 传递工具定义（原生 Function Calling）
    };

    const response = await ollamaClient.chat(chatRequest);
    
    logger.info('local-service', 'chat.llm.response.received', '收到 LLM 响应', {
      traceId: requestTraceId,
      model: response.model,
      messageLength: response.message?.length || 0,
      done: response.done,
      duration: Date.now() - startTime,
      evalCount: response.evalCount,
      promptEvalCount: response.promptEvalCount
    });
    
    res.json(response);
  } catch (error: any) {
    const duration = Date.now() - startTime;
    logger.error('local-service', 'chat.api.error', error.message || 'Unknown error', {
      traceId: requestTraceId,
      code: error.code,
      errorType: error.constructor?.name || 'Unknown',
      stack: error.stack,
      duration,
      requestBody: {
        messageLength: req.body.message?.length || 0,
        hasHistory: !!req.body.history,
        model: req.body.model,
        prompt: req.body.prompt || req.body.mode
      }
    });
    res.status(500).json({
      traceId: req.body.traceId || 'unknown',
      code: 'InternalError',
      message: error.message || 'Unknown error'
    });
  }
});

// AI 聊天接口（流式，使用 SSE）
app.post('/chat/stream', async (req: Request, res: Response) => {
  const requestTraceId = req.body.traceId || `chat-stream-${Date.now()}`;
  const startTime = Date.now();
  
  try {
    logger.info('local-service', 'chatStream.request.start', '收到流式聊天请求', {
      traceId: requestTraceId,
      messageLength: req.body.message?.length || 0,
      hasHistory: !!req.body.history,
      historyLength: Array.isArray(req.body.history) ? req.body.history.length : 0,
      model: req.body.model,
      prompt: req.body.prompt || req.body.mode,
      requestedWorkspaceRoot: req.body.workspaceRoot
    });

    const { message, history, model, traceId, prompt: promptKey, mode, workspaceRoot: requestedRoot, openFiles } = req.body;
    const { root: effectiveRoot, valid } = await resolveWorkspaceRoot(requestedRoot);
    if (!valid) {
      logger.warn('local-service', 'chatStream.workspace.invalid', '工作区路径无效', {
        traceId: requestTraceId,
        requestedRoot,
        effectiveRoot
      });
      return res.status(400).json({
        traceId: traceId || 'unknown',
        code: 'WorkspaceNotAccessible',
        message: `Workspace root not accessible: ${effectiveRoot}`
      });
    }

    if (!message) {
      logger.warn('local-service', 'chatStream.message.missing', '消息内容为空', {
        traceId: requestTraceId
      });
      return res.status(400).json({
        traceId: traceId || 'unknown',
        code: 'BadRequest',
        message: 'message is required'
      });
    }

    logger.info('local-service', 'chatStream.workspace.resolved', '工作区路径已解析', {
      traceId: requestTraceId,
      effectiveRoot,
      requestedRoot,
      openFilesCount: openFiles?.length || 0
    });

    const providedFiles = normalizeProvidedFiles(req.body.files);

    // 设置 SSE 响应头
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    if ((res as any).flushHeaders) {
      (res as any).flushHeaders();
    }
    res.write(': connected\n\n');

    logger.info('local-service', 'chatStream.sse.headers.sent', 'SSE 响应头已发送', {
      traceId: requestTraceId
    });

    // 获取当前用户ID（从请求中获取或使用默认值）
    const currentUserId = req.body.userId || '18300676767';
    
    // 加载用户数据和交互历史
    const { UserDataStore } = await import('./modules/user/userDataStore');
    const { userProfileManager } = await import('./modules/user/profile');
    const { behaviorAnalyzer } = await import('./modules/user/behaviorAnalyzer');
    
    const userDataStore = new UserDataStore(effectiveRoot);
    const interactionHistory = userDataStore.readInteractionHistory(currentUserId);
    let userProfile = userDataStore.readUserProfile(currentUserId) || userProfileManager.getUserProfile(effectiveRoot);
    
    // 检测用户消息中是否有明确的方法论要求
    const explicitMethodology = detectExplicitMethodology(message);
    
    // 如果交互历史足够，进行行为分析
    if (interactionHistory.length >= 3) {
      try {
        const toolContext: ToolContext = {
          workspaceRoot: effectiveRoot,
          sessionId: traceId || requestTraceId,
          traceId: requestTraceId
        };
        
        const behaviorAnalysis = await behaviorAnalyzer.analyzeBehavior(interactionHistory, toolContext);
        
        // 应用分析结果到用户画像
        userProfile = behaviorAnalyzer.applyToProfile(behaviorAnalysis, userProfile);
        
        // 保存更新后的用户画像
        userDataStore.saveUserProfile(currentUserId, userProfile);
        
        logger.info('local-service', 'behavior.analysis.completed', '用户行为分析完成', {
          traceId: requestTraceId,
          userId: currentUserId,
          methodologyPreferences: behaviorAnalysis.methodologyPreferences.length
        });
      } catch (error: any) {
        logger.warn('local-service', 'behavior.analysis.failed', '行为分析失败', {
          traceId: requestTraceId,
          error: error.message
        });
      }
    }

    // 构建消息历史
    const messages: ChatMessage[] = [];
    // 意图识别：优先使用 LLM，降级到规则匹配
    let intentResult: any;
    try {
      const { llmIntentDetector } = await import('./modules/intent/llmIntentDetector');
      intentResult = await llmIntentDetector.detect(message, {
        workspaceRoot: effectiveRoot,
        userProfile,
        conversationHistory: history
      });
      logger.info('local-service', 'intent.detected.llm', `LLM 检测到意图: ${intentResult.type}`, {
        traceId: requestTraceId,
        intent: intentResult.type,
        confidence: intentResult.confidence,
        reason: intentResult.reason,
        requiresExploration: (intentResult as any).requiresExploration,
        methodology: (intentResult as any).methodology
      });
    } catch (error: any) {
      // 降级到规则匹配
      logger.warn('local-service', 'intent.detection.fallback', 'LLM 意图识别失败，使用规则匹配', {
        traceId: requestTraceId,
        error: error.message
      });
      intentResult = intentDetector.detect(message);
      logger.info('local-service', 'intent.detected.rule', `规则检测到意图: ${intentResult.type}`, {
        traceId: requestTraceId,
        intent: intentResult.type,
        confidence: intentResult.confidence,
        reason: intentResult.reason
      });
    }
    logger.info('local-service', 'intent.detected', `检测到意图: ${intentResult.type}`, {
      traceId: requestTraceId,
      intent: intentResult.type,
      confidence: intentResult.confidence,
      reason: intentResult.reason,
      messagePreview: message.slice(0, 100)
    });

    // ========== 上下文管理：Topic 管理、语义关联、上下文构建 ==========
    const { topicManager } = await import('./modules/context');
    const { semanticRelevanceAnalyzer } = await import('./modules/context');
    const { contextBuilder } = await import('./modules/context');
    const { checkContextLimit } = await import('./modules/context');
    
    // 获取或创建当前 Topic
    let currentTopic = topicManager.getCurrentTopic(currentUserId, effectiveRoot);
    if (!currentTopic) {
      // 新窗口，创建新 Topic
      currentTopic = topicManager.createTopic(currentUserId, effectiveRoot, message);
      logger.info('local-service', 'topic.created', '新 Topic 已创建', {
        topicId: currentTopic.topicId,
        userId: currentUserId
      });
    } else {
      // 添加用户消息到当前 Topic
      topicManager.addMessage(currentUserId, currentTopic.topicId, 'user', message);
    }
    
    // 获取当前 Topic 的历史对话（用于语义关联）
    const currentTopicHistory = currentTopic.messages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => ({ role: m.role, content: m.content }));
    
    // 语义关联分析
    const relevance = await semanticRelevanceAnalyzer.analyzeRelevance(
      message,
      currentTopicHistory.slice(0, -1), // 排除当前消息
      requestTraceId
    );
    
    logger.info('local-service', 'relevance.analyzed', '语义关联分析完成', {
      traceId: requestTraceId,
      relevance: relevance.relevance,
      rounds: relevance.rounds,
      needsPreviousTopic: relevance.needsPreviousTopic
    });
    
    // 获取上一轮 Topic 的摘要（如果有）
    let previousTopicSummary: any = null;
    if (relevance.needsPreviousTopic) {
      // 查找上一轮 Topic（按创建时间排序，取倒数第二个）
      const allTopics = Array.from((topicManager as any).topics.values())
        .filter((t: any) => t.userId === currentUserId && t.workspaceRoot === effectiveRoot)
        .sort((a: any, b: any) => b.createdAt - a.createdAt);
      
      if (allTopics.length > 1) {
        const previousTopic: any = allTopics[1];
        if (previousTopic.summary) {
          previousTopicSummary = previousTopic.summary;
        } else {
          // 如果还没有摘要，尝试提炼
          try {
            previousTopicSummary = await topicManager.summarizeTopic(currentUserId, previousTopic.topicId);
          } catch (error: any) {
            logger.warn('local-service', 'previous.topic.summarize.failed', '提炼上一轮 Topic 失败', {
              error: error.message
            });
          }
        }
      }
    }
    
    // 构建上下文
    let conversationContext = contextBuilder.buildContext(
      message,
      currentTopic,
      relevance,
      previousTopicSummary
    );
    
    // 检查上下文长度（在构建完整提示词前先估算，实际检查在提示词构建后）
    // 注意：这里只是初步估算，最终检查会在提示词构建完成后进行
    const estimatedContextLength = conversationContext.contextText.length;
    const contextCheck = checkContextLimit(conversationContext.contextText, 32768, 0.8);
    
    if (contextCheck.exceeds) {
      logger.warn('local-service', 'context.limit.exceeded', '上下文长度超出限制，切换 Topic', {
        traceId: requestTraceId,
        currentTokens: contextCheck.currentTokens,
        limitTokens: contextCheck.limitTokens,
        estimatedLength: estimatedContextLength
      });
      
      // 切换 Topic
      const { previousTopic, newTopic } = await topicManager.switchTopic(
        currentUserId,
        effectiveRoot,
        message
      );
      
      currentTopic = newTopic;
      previousTopicSummary = previousTopic;
      
      // 重新构建上下文
      conversationContext = contextBuilder.buildContext(
        message,
        currentTopic,
        { relevance: 0, rounds: 0, needsPreviousTopic: !!previousTopic },
        previousTopicSummary
      );
    }

    const requiresCodeOutput = intentDetector.requiresCodeOutput(intentResult.type);
    if (requiresCodeOutput && providedFiles.length === 0) {
      logger.warn('local-service', 'chatStream.context.missing', 'CodeGen/Modify 缺少文件上下文，拒绝生成', {
        traceId: requestTraceId,
        intent: intentResult.type,
        messagePreview: message.slice(0, 80)
      });
      res.write(`data: ${JSON.stringify({
        error: 'CodeGen/Modify 请求需要提供 files 数组（[{ path, content, mtime?, hash? }]），请先读取相关文件后再生成修改。'
      })}\n\n`);
      if ((res as any).flush) {
        (res as any).flush();
      }
      return res.end();
    }

    const promptId = promptKey || mode || 'default';
    
    // 准备工具定义（用于原生 Function Calling）- 在 try 块外定义，确保作用域覆盖整个函数
    const adapter = new OllamaFunctionCallingAdapter();
    const tools = toolRegistry.getExposedTools(); // 只获取暴露给 LLM 的工具
    const toolsDefinition = adapter.convertTools(tools); // 转换为结构化格式
    
    try {
      logger.info('local-service', 'chatStream.prompt.loading', '加载提示词', {
        traceId: requestTraceId,
        promptId
      });

      const systemPrompt = promptManager.getPrompt(promptId);
      // 增强系统提示词，添加工作区信息和意图约束
      let enhancedPrompt = systemPrompt.content;
      const basePromptLength = enhancedPrompt.length;
      
      // 注意：不再将工具说明添加到提示词中，而是通过 API 的 tools 参数传递
      // 这样可以启用 Ollama 的原生 Function Calling
      
      if (effectiveRoot) {
        const workspaceContext = await buildWorkspaceContext(effectiveRoot, openFiles);
        enhancedPrompt += workspaceContext;
        logger.info('local-service', 'chatStream.context.workspace', '工作区上下文已添加', {
          traceId: requestTraceId,
          contextLength: workspaceContext.length,
          openFilesCount: openFiles?.length || 0
        });
      }
      
      // 构建任务链：优先使用 LLM，降级到规则匹配
      let taskChain: any;
      try {
        const { llmTaskChainBuilder } = await import('./modules/tools/chain/llmTaskChainBuilder');
        taskChain = await llmTaskChainBuilder.buildTaskChain(intentResult, {
          message,
          workspaceRoot: effectiveRoot,
          hasFilePath: !!openFiles?.length,
          filePath: openFiles?.[0]?.path,
          isModification: intentResult.type === IntentType.MODIFY,
          userProfile
        });
        logger.info('local-service', 'taskchain.built.llm', 'LLM 构建任务链成功', {
          traceId: requestTraceId,
          nodeCount: taskChain.nodes.length
        });
      } catch (error: any) {
        // 降级到规则匹配
        logger.warn('local-service', 'taskchain.build.fallback', 'LLM 任务链构建失败，使用规则匹配', {
          traceId: requestTraceId,
          error: error.message
        });
        const { taskChainBuilder } = await import('./modules/tools/chain/taskChainBuilder');
        taskChain = taskChainBuilder.buildTaskChain(intentResult, {
          message,
          workspaceRoot: effectiveRoot,
          hasFilePath: !!openFiles?.length,
          filePath: openFiles?.[0]?.path,
          isModification: intentResult.type === IntentType.MODIFY
        });
      }

      // 如果有任务链，添加简要说明到提示词中（给 LLM 参考）
      if (taskChain.nodes.length > 0) {
        let taskChainGuidance = '\n\n## 推荐的任务执行链（系统会自动执行部分只读任务）\n\n';
        taskChainGuidance += '根据你的意图和项目上下文，系统推荐以下工具调用顺序（仅供你理解整个流程）：\n\n';
        taskChain.nodes.forEach((node: any, index: number) => {
          taskChainGuidance += `${index + 1}. **${node.tool.name}**`;
          if (node.required) {
            taskChainGuidance += '（必需）';
          }
          taskChainGuidance += `：${node.reason}\n`;
          if (node.dependsOn && node.dependsOn.length > 0) {
            taskChainGuidance += `   - 依赖：${node.dependsOn.join(', ')}\n`;
          }
        });
        enhancedPrompt += taskChainGuidance;
      }

      // 对于 QUERY / ANALYZE 等只读意图，尝试预先执行任务链，将结果摘要提供给 LLM
      if (
        taskChain.nodes.length > 0 &&
        (intentResult.type === IntentType.QUERY || intentResult.type === IntentType.ANALYZE)
      ) {
        try {
          const { taskChainExecutor } = await import('./modules/tools/chain/taskChainExecutor');
          const toolContext: ToolContext = {
            workspaceRoot: effectiveRoot,
            sessionId: traceId || requestTraceId,
            traceId: requestTraceId
          };

          const executionResult = await taskChainExecutor.executeTaskChain(taskChain, toolContext);

          if (executionResult.results.length > 0) {
            let execSummary = '\n\n## 预执行的分析任务结果（由系统自动完成）\n';
            execSummary += '在你开始回答之前，系统已经自动调用了一些只读工具，结果摘要如下：\n\n';

            executionResult.results.forEach(r => {
              execSummary += `- 工具 **${r.toolName}**：${r.success ? '成功' : '失败'}\n`;
              if (r.success && r.result.data) {
                // 只展示简短预览，避免占满上下文
                const preview =
                  typeof r.result.data === 'string'
                    ? r.result.data
                    : JSON.stringify(r.result.data, null, 2);
                execSummary += `  - 数据预览：\`${preview.slice(0, 200)}${
                  preview.length > 200 ? '...（已截断）' : ''
                }\`\n`;
              } else if (!r.success && r.result.error) {
                execSummary += `  - 错误：${r.result.error}\n`;
              }
            });

            execSummary +=
              '\n你可以直接基于以上工具结果进行分析和回答，无需再次请求这些基础信息。除非确有必要，请避免重复调用相同的只读工具。\n';

            enhancedPrompt += execSummary;
          }
        } catch (chainError: any) {
          logger.warn('local-service', 'chatStream.taskChain.execute.failed', '任务链预执行失败', {
            traceId: requestTraceId,
            error: chainError?.message || String(chainError)
          });
        }
      }
      
      // 添加代码生成/修改流程说明（区分从0到1和修改现有功能）
      const isFromScratch = !providedFiles.length && !openFiles?.length && 
        (intentResult.type === IntentType.GENERATE || intentResult.type === IntentType.MODIFY);
      
      let optimizationFlow = `\n\n## 代码生成/修改流程\n` +
        `当你需要生成、修改、查看或优化代码时，请遵循以下原则：\n` +
        `\n`;
      
      if (isFromScratch) {
        // 从0到1的场景
        optimizationFlow += `### ⚠️ 重要：这是"从0到1"创建新功能的场景\n` +
          `项目中没有相关文件，你需要完整执行以下流程：\n` +
          `\n` +
          `### 1. 需求分析（Plan）\n` +
          `- 仔细分析用户的自然语言需求\n` +
          `- 确定需要创建哪些文件和功能模块\n` +
          `- 理解业务逻辑和技术要求\n` +
          `\n` +
          `### 2. 项目探索（Plan）\n` +
          `- **必须**先使用工具探索项目结构（list_files）\n` +
          `- **必须**读取关键配置文件（read_file）了解技术栈、框架、数据库类型等\n` +
          `- **必须**分析现有代码模式（analyze_code_structure 或 search_code）了解编码风格\n` +
          `- 理解项目的架构模式和设计规范\n` +
          `\n` +
          `### 3. 设计阶段（Plan）\n` +
          `- 基于项目技术栈，设计数据结构（如数据库表结构）\n` +
          `- 设计代码结构（类、函数、模块）\n` +
          `- 考虑与现有代码的集成方式\n` +
          `\n` +
          `### 4. 生成代码（Do）\n` +
          `- 使用标准的 diff 格式输出代码变更\n` +
          `- 对于新文件，使用 \`--- /dev/null\` 和 \`+++ b/文件路径\`\n` +
          `- 确保路径使用相对路径，使用正斜杠分隔符\n` +
          `- 遵循项目的编码规范和设计模式\n` +
          `\n` +
          `### 5. 应用变更（Do）\n` +
          `- **必须**调用 apply_code_changes 工具实际创建文件\n` +
          `- 不能只返回文本，必须实际创建文件\n` +
          `\n` +
          `### 6. 工具使用\n` +
          `- **必须**先执行探索任务链（list_files、read_file、analyze_code_structure）\n` +
          `- 系统已为你配置了工具注册中心，你可以根据工具描述自主选择使用\n` +
          `- **工具调用只能通过 Function Calling API 执行**，这是系统唯一支持的方式\n` +
          `- **系统不会解析文本中的 JSON 工具调用**，即使你输出 JSON 代码块，系统也不会执行\n` +
          `- **绝对禁止**在回答文本中输出任何工具调用相关的 JSON 格式或代码块标记\n` +
          `- 工具执行结果会自动返回给你，你可以基于结果继续分析和回答\n` +
          `- **关键**：不要只探索不生成，探索完成后必须生成代码并调用 apply_code_changes\n`;
      } else {
        // 修改现有功能的场景
        optimizationFlow += `### 1. 理解需求\n` +
          `- 仔细分析用户的自然语言需求\n` +
          `- 确定需要查看或修改的文件和功能\n` +
          `\n` +
          `### 2. 了解项目现状\n` +
          `- 生成新代码前，建议先了解项目现状\n` +
          `- 如果文件内容不在上下文中，可以使用工具获取\n` +
          `- 理解现有代码的逻辑、结构和依赖关系\n` +
          `\n` +
          `### 3. 分析代码\n` +
          `- 基于实际文件内容，理解代码的当前实现\n` +
          `- 识别需要修改的部分\n` +
          `- 分析修改的影响范围\n` +
          `- **核心原则：增量修改，绝不覆盖**\n` +
          `  * 如果文件已存在，必须保留所有现有函数、类、变量\n` +
          `  * 只添加新功能，不删除或修改现有功能（除非用户明确要求）\n` +
          `  * 确保修改不会破坏现有功能\n` +
          `\n` +
          `### 4. 生成代码变更\n` +
          `- 使用标准的 diff 格式输出代码变更\n` +
          `- **关键：diff 格式必须只显示变更部分，保留所有未修改的代码**\n` +
          `  * 如果文件已存在，使用 \`--- a/文件路径\` 和 \`+++ b/文件路径\`\n` +
          `  * 只显示新增的行（+）和修改的行（-），保留所有未修改的行\n` +
          `  * 如果只是添加新函数，只显示新增的部分，不要重写整个文件\n` +
          `- 确保路径使用相对路径，使用正斜杠分隔符\n` +
          `\n` +
          `### 5. 工具使用\n` +
          `- 系统已为你配置了工具注册中心，你可以根据工具描述自主选择使用\n` +
          `- **工具调用只能通过 Function Calling API 执行**，这是系统唯一支持的方式\n` +
          `- **系统不会解析文本中的 JSON 工具调用**，即使你输出 JSON 代码块，系统也不会执行\n` +
          `- **绝对禁止**在回答文本中输出任何工具调用相关的 JSON 格式或代码块标记\n` +
          `- 工具执行结果会自动返回给你，你可以基于结果继续分析和回答\n`;
      }
      
      enhancedPrompt += optimizationFlow;
      
      // ========== 注入对话上下文 ==========
      if (conversationContext.contextText) {
        enhancedPrompt += '\n\n';
        enhancedPrompt += '## 对话历史上下文\n\n';
        enhancedPrompt += conversationContext.contextText;
        logger.info('local-service', 'chatStream.context.conversation', '对话上下文已注入', {
          traceId: requestTraceId,
          contextLength: conversationContext.contextText.length,
          hasPreviousTopic: !!conversationContext.previousTopicSummary,
          historyRounds: relevance.rounds
        });
      }
      
      // 根据意图添加约束
      const intentConstraint = buildIntentConstraint(intentResult.type);
      enhancedPrompt += intentConstraint;
      
      // ========== 最终上下文长度检查（在完整提示词构建后）==========
      // 注意：这里检查的是完整提示词，包括系统提示词、工具说明、工作区上下文、对话历史等
      // 如果超出限制，会在后续添加用户画像和方法论之前进行简化
      
      // 使用智能方法论选择器
      const { methodologySelector } = await import('./modules/methodology/methodologySelector');
      const methodologySelection = await methodologySelector.selectMethodology({
        intentType: intentResult.type,
        message,
        complexity: estimateComplexity(message, intentResult),
        hasFileContext: providedFiles.length > 0 || !!openFiles?.length,
        isModification: intentResult.type === IntentType.MODIFY,
        requiresExploration: (intentResult as any).requiresExploration || false,
        userProfile,
        explicitMethodology: explicitMethodology || undefined
      });

      const finalMethodology = methodologySelection.methodology.id;
      
      logger.info('local-service', 'methodology.selected', '方法论选择完成', {
        traceId: requestTraceId,
        methodology: finalMethodology,
        confidence: methodologySelection.confidence,
        reason: methodologySelection.reason,
        alternatives: methodologySelection.alternatives?.map((m: any) => m.id) || []
      });
      
      // 添加用户画像上下文（动态调整提示词）
      const userProfileContext = userProfileManager.toPromptContext(userProfile);
      if (userProfileContext) {
        enhancedPrompt += '\n\n## 用户画像与偏好\n';
        enhancedPrompt += userProfileContext;
        enhancedPrompt += '\n\n请根据用户的沟通风格、工作方法和偏好，调整你的回答方式和深度。';
      }
      
      // 添加方法论指导（使用智能选择器）
      if (finalMethodology) {
        const guidelines = methodologySelector.getMethodologyGuidelines(finalMethodology);
        enhancedPrompt += guidelines;
        
        if (explicitMethodology) {
          enhancedPrompt += '**⚠️ 重要：这是用户在当前消息中明确要求的方法论，必须严格遵守。**\n\n';
        } else if (methodologySelection.confidence >= 0.8) {
          enhancedPrompt += `**✅ 置信度: ${(methodologySelection.confidence * 100).toFixed(0)}%** - 这是根据场景特征智能选择的方法论。\n\n`;
        } else {
          enhancedPrompt += `**⚠️ 置信度: ${(methodologySelection.confidence * 100).toFixed(0)}%** - 如果此方法论不适合，可以考虑备选方案。\n\n`;
        }
        
        // 如果有备选方案，也提供参考
        if (methodologySelection.alternatives && methodologySelection.alternatives.length > 0) {
          enhancedPrompt += `**备选方法论**: ${methodologySelection.alternatives.map((m: any) => m.name).join('、')}\n\n`;
        }
      }
      
      logger.info('local-service', 'chatStream.prompt.enhanced', '提示词已增强', {
        traceId: requestTraceId,
        baseLength: basePromptLength,
        enhancedLength: enhancedPrompt.length,
        intent: intentResult.type
      });
      logger.debug('local-service', 'chatStream.prompt.full', '系统提示词（含工作区与意图约束）', {
        traceId: requestTraceId,
        enhancedPrompt
      });
      
      // 添加上下文访问说明
      const contextAccessNote = `\n\n## 上下文和历史记录访问\n` +
        `- **你可以访问当前对话的历史记录**：系统会自动将之前的对话内容传递给你\n` +
        `- **你可以回顾之前的对话**：如果用户询问"回顾上下文"、"之前说了什么"等问题，你可以直接基于历史记录回答\n` +
        `- **历史记录包含**：之前的用户问题和你的回答、工具调用结果等\n` +
        `- **当前工作区信息**：已包含在系统提示词中，包括文件列表、项目结构等\n` +
        `\n` +
        `**重要**：当用户询问上下文相关问题时，你应该基于历史记录回答，而不是要求用户重新提供信息。\n`;
      enhancedPrompt += contextAccessNote;
      
      messages.push({
        role: systemPrompt.role,
        content: enhancedPrompt
      });

      // 注入已提供的文件内容，确保模型基于真实上下文生成
      if (providedFiles.length > 0) {
        const filesContext = buildFilesContext(providedFiles);
        messages.push({
          role: 'system',
          content: filesContext
        });
      }
    } catch (promptError: any) {
      logger.error('local-service', 'prompt.error', promptError.message || 'Unknown prompt', {
        traceId: requestTraceId,
        promptId,
        error: promptError.message,
        stack: promptError.stack
      });
      res.write(`data: ${JSON.stringify({ error: promptError.message || 'Prompt not found' })}\n\n`);
      if ((res as any).flush) {
        (res as any).flush();
      }
      return res.end();
    }

    // 添加历史消息
    let historyCount = 0;
    if (history && Array.isArray(history)) {
      history.forEach((h: any) => {
        if (h.role && h.content) {
          messages.push({
            role: h.role as 'user' | 'assistant',
            content: h.content
          });
          historyCount++;
        }
      });
      
      logger.info('local-service', 'chatStream.history.added', '历史记录已添加', {
        traceId: requestTraceId,
        historyCount,
        totalMessages: messages.length
      });
    }

    // 添加当前消息
    messages.push({
      role: 'user',
      content: message
    });

    logger.info('local-service', 'chatStream.messages.prepared', '消息列表已准备', {
      traceId: requestTraceId,
      totalMessages: messages.length,
      historyCount,
      systemMessageLength: messages[0]?.content?.length || 0,
      userMessageLength: message.length
    });

    let chatRequest: ChatRequest = {
      messages,
      model: model || undefined,
      stream: true,
      traceId: requestTraceId,
      tools: toolsDefinition.length > 0 ? toolsDefinition : undefined // 传递工具定义（原生 Function Calling）
    };

    logger.info('local-service', 'chatStream.llm.request.start', '开始调用 LLM 流式接口', {
      traceId: requestTraceId,
      model: chatRequest.model || 'default',
      messageCount: messages.length,
      toolsCount: toolsDefinition.length,
      toolsProvided: !!chatRequest.tools,
      toolNames: toolsDefinition.length > 0 ? toolsDefinition.map(t => t.function.name).slice(0, 5) : []
    });

    // 发送流式数据，支持工具调用循环
    // 注意：adapter 和 toolsDefinition 已在上面定义（第874-877行）
    const toolContext: ToolContext = {
      workspaceRoot: effectiveRoot,
      sessionId: requestTraceId,
      traceId: requestTraceId
    };
    let currentRound = 0;
    let fullResponse = ''; // 收集完整响应，用于解析工具调用
    let finalChunkCount = 0;
    let finalTotalContentLength = 0;
    const allToolCalls: string[] = []; // 收集所有工具调用名称
    const toolCallHistory: Array<{ round: number; toolNames: string[]; timestamp: number }> = []; // 工具调用历史（用于死循环检测）
    
    // 轻量纠偏探测（只在服务端检测，不改变模型输出，仅在末尾追加纠偏提示）
    const reFileMeta = /^(?:\s*(?:[-*•·]\s*|\d+[.)]\s*)?)?(语言|文件)\s*[:：]\s*(.+)$/m;
    let sawFileMeta = false;
    let sawDiffFence = false;
    let sawOrdinaryFence = false;
    let sawAbsolutePath = false;
    const reOrdinaryFence = /```(?!diff)/i;
    const reDiffFence = /```diff/i;
    const reAbsolutePath = /([A-Za-z]:[\\/]|^\/)/;
    const reSelfCheck = /格式自检\s*[:：]/;
    const reCodeGenHint = /(实现|生成|编写|创建|CRUD|增删改查|后端\s*API|接口|控制器|Controller|Service|模块|脚手架)/i;
    const likelyCodeGen = reCodeGenHint.test(message || '');
    let sawSelfCheck = false;
    
    try {
      while (true) { // 工具调用循环（无轮数限制，由 LLM 自主决定何时停止）
        // ========== 智能死循环检测（不限制正常使用）==========
        // 只在检测到真正的死循环模式时才停止，不限制正常的工具调用
        if (currentRound >= 4) {
          // 检查是否有循环模式（例如：A -> B -> C -> A -> B -> C）
          // 需要至少 4 轮才能检测到循环模式
          const recentRounds = toolCallHistory.slice(-4);
          const recentToolNames = recentRounds.map(r => r.toolNames.sort().join(','));
          
          // 检测循环模式：前 2 轮和后 2 轮是否相同
          if (recentToolNames.length >= 4) {
            const firstTwo = recentToolNames.slice(0, 2).join(' -> ');
            const lastTwo = recentToolNames.slice(2, 4).join(' -> ');
            
            if (firstTwo === lastTwo) {
              logger.warn('local-service', 'toolCalls.loop.detected', '检测到工具调用死循环模式', {
                traceId: requestTraceId,
                pattern: firstTwo,
                currentRound,
                history: recentToolNames
              });
              res.write(`data: ${JSON.stringify({
                content: `\n\n[系统提示] 检测到工具调用死循环模式（${firstTwo}），为避免无限循环已停止执行。如果这是正常的工作流程，请调整任务策略。\n`
              })}\n\n`);
              if ((res as any).flush) {
                (res as any).flush();
              }
              break;
            }
          }
          
          // 检测完全重复：连续 3 轮使用完全相同的工具组合
          if (recentToolNames.length >= 3) {
            const lastThree = recentToolNames.slice(-3);
            if (lastThree[0] === lastThree[1] && lastThree[1] === lastThree[2]) {
              logger.warn('local-service', 'toolCalls.repeat.detected', '检测到完全重复的工具调用', {
                traceId: requestTraceId,
                pattern: lastThree[0],
                currentRound
              });
              res.write(`data: ${JSON.stringify({
                content: `\n\n[系统提示] 检测到连续 3 轮使用相同的工具组合（${lastThree[0]}），为避免无效重复已停止执行。\n`
              })}\n\n`);
              if ((res as any).flush) {
                (res as any).flush();
              }
              break;
            }
          }
        }
        
        // 如果是第二轮及以后，需要重新构建请求（包含工具调用结果）
        if (currentRound > 0) {
          // 重新构建 chatRequest，包含工具调用结果
          chatRequest = {
            messages,
            model: model || undefined,
            stream: true,
            traceId: requestTraceId,
            tools: toolsDefinition.length > 0 ? toolsDefinition : undefined // 传递工具定义（原生 Function Calling）
          };
        }
        
        // 重置响应收集
        fullResponse = '';
        let chunkCount = 0;
        let totalContentLength = 0;
        
        // 流式调用 LLM
      let streamToolCalls: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }> | null = null;
      for await (const chunk of ollamaClient.chatStream(chatRequest)) {
        // 检查是否是工具调用对象
        if (typeof chunk === 'object' && chunk !== null && 'type' in chunk && chunk.type === 'tool_calls') {
          const toolCallsObj = chunk as { type: 'tool_calls'; toolCalls: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }> };
          streamToolCalls = toolCallsObj.toolCalls;
          logger.info('local-service', 'chatStream.toolCalls.received', '从流式响应中接收到工具调用', {
            toolCallCount: streamToolCalls.length,
            tools: streamToolCalls.map(tc => tc.function.name),
            round: currentRound
          }, requestTraceId);
          continue; // 跳过工具调用对象，不处理为文本内容
        }
        
        // 确保 chunk 是字符串
        if (typeof chunk !== 'string') {
          console.error('[Server] ⚠️【根因定位】chunk 不是字符串也不是工具调用对象！', {
            type: typeof chunk,
            value: chunk,
            valuePreview: typeof chunk === 'object' && chunk !== null 
              ? (Array.isArray(chunk) 
                  ? `[Array(${chunk.length})]` 
                  : JSON.stringify(chunk).substring(0, 200))
              : String(chunk).substring(0, 200),
            isArray: Array.isArray(chunk),
            chunkCount,
            round: currentRound,
            traceId: chatRequest.traceId
          });
          continue; // 跳过非字符串内容
        }
        
        const chunkValue = chunk;
        
        chunkCount++;
        totalContentLength += chunkValue.length;
          fullResponse += chunkValue; // 累积完整响应
          finalChunkCount = chunkCount;
          finalTotalContentLength = totalContentLength;

        // 纠偏信号检测
        if (!sawFileMeta && reFileMeta.test(chunkValue)) {
          sawFileMeta = true;
        }
        if (!sawDiffFence && reDiffFence.test(chunkValue)) {
          sawDiffFence = true;
        }
        if (!sawOrdinaryFence && reOrdinaryFence.test(chunkValue)) {
          sawOrdinaryFence = true;
        }
        if (!sawAbsolutePath && reAbsolutePath.test(chunkValue)) {
          sawAbsolutePath = true;
        }
        if (!sawSelfCheck && reSelfCheck.test(chunkValue)) {
          sawSelfCheck = true;
        }
        
        // SSE 格式：data: <content>\n\n
        if (chunkCount % 10 === 0 || chunkValue.length > 100) {
          logger.debug('local-service', 'chatStream.sse.write', '向前端推送文本块', {
            traceId: chatRequest.traceId,
            chunkCount,
            chunkLength: chunkValue.length,
            totalLength: totalContentLength,
            snippet: chunkValue.slice(0, 80),
            round: currentRound
          });
        }
        
        res.write(`data: ${JSON.stringify({ content: chunkValue })}\n\n`);
        
        // 记录流式输出的关键节点
        if (chunkCount === 1) {
          logger.info('local-service', 'chatStream.sse.started', '开始流式输出', {
            round: currentRound
          }, chatRequest.traceId);
        }
        if ((res as any).flush) {
          (res as any).flush();
        }
        }
        
        // 打印本轮 LLM 的完整响应内容（调试用，可能非常长）
        logger.debug('local-service', 'chatStream.llm.response.full', 'LLM 本轮完整响应内容', {
          traceId: requestTraceId,
          round: currentRound,
          response: fullResponse
        });

        // ========== 重要：先解析工具调用，再清理用于前端显示的 JSON ==========
        // 优先使用从流式响应中接收到的工具调用（原生 Function Calling）
        let toolCalls: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }> = [];
        if (streamToolCalls && streamToolCalls.length > 0) {
          toolCalls = streamToolCalls;
          logger.info('local-service', 'chatStream.toolCalls.usingStream', '使用流式响应中的工具调用', {
            toolCallCount: toolCalls.length,
            tools: toolCalls.map(tc => tc.function.name),
            round: currentRound
          }, requestTraceId);
        } else {
          // Fallback：从文本中解析工具调用（仅用于兼容旧版本，新版本不应使用）
          // 注意：此 fallback 仅用于向后兼容，LLM 应该使用 Function Calling API
          // 如果频繁触发此 fallback，说明提示词需要优化
          toolCalls = adapter.parseToolCalls(fullResponse);
          if (toolCalls.length > 0) {
            logger.warn('local-service', 'chatStream.toolCalls.fallback.used', '使用了 fallback 解析工具调用（应该使用 Function Calling API）', {
              traceId: requestTraceId,
              toolCount: toolCalls.length,
              tools: toolCalls.map(tc => tc.function.name)
            });
          }
        }
        
        // Fallback：如果未解析出工具调用，尝试从整体文本中抽取首个 JSON 对象再解析
        if (!toolCalls || toolCalls.length === 0) {
          try {
            // 尝试从代码块中提取 JSON
            const jsonBlockMatch = fullResponse.match(/```(?:json|JSON)?\s*([\s\S]*?)\s*```/);
            if (jsonBlockMatch) {
              const jsonText = jsonBlockMatch[1].trim();
              if (jsonText.startsWith('{') && jsonText.includes('"tool"')) {
                const parsed = JSON.parse(jsonText);
                if (parsed.tool) {
                  toolCalls = [
                    {
                      id: `call_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
                      type: 'function',
                      function: {
                        name: parsed.tool,
                        arguments: JSON.stringify(parsed.params || {})
                      }
                    }
                  ];
                  logger.debug('local-service', 'chatStream.toolCalls.fallback.jsonBlock', '通过 fallback 从 JSON 代码块解析到工具调用', {
                    traceId: requestTraceId,
                    tool: parsed.tool
                  });
                }
              }
            }
            
            // 如果还是没找到，尝试从纯文本中提取（支持多行 JSON）
            if (!toolCalls || toolCalls.length === 0) {
              const jsonMatch = fullResponse.match(/\{\s*"tool"\s*:\s*"[^"]+"\s*,\s*"params"\s*:\s*\{[\s\S]*?\}\s*\}/m);
              if (jsonMatch) {
                try {
                  const parsed = JSON.parse(jsonMatch[0]);
                  if (parsed.tool) {
                    toolCalls = [
                      {
                        id: `call_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
                        type: 'function',
                        function: {
                          name: parsed.tool,
                          arguments: JSON.stringify(parsed.params || {})
                        }
                      }
                    ];
                    logger.debug('local-service', 'chatStream.toolCalls.fallback.inline', '通过 fallback 从内联 JSON 解析到工具调用', {
                      traceId: requestTraceId,
                      tool: parsed.tool
                    });
                  }
                } catch (parseErr: any) {
                  logger.warn('local-service', 'chatStream.toolCalls.fallback.parseFailed', 'fallback 解析工具调用失败', {
                    traceId: requestTraceId,
                    error: parseErr.message,
                    jsonSnippet: jsonMatch[0].substring(0, 200)
                  });
                }
              }
            }
          } catch (err: any) {
            logger.warn('local-service', 'chatStream.toolCalls.fallback.failed', 'fallback 解析工具调用失败', {
              traceId: requestTraceId,
              error: err.message
            });
          }
        }
        
        // 清理所有意图类型响应中的工具调用 JSON（避免前端渲染）
        // 工具调用应该通过函数调用机制执行，而不是作为文本输出
        // 只清理工具调用格式的 JSON，不影响正常的 JSON 数据
        
        // 1. 移除未完成的代码块标记（如 ```json\n 或 ```json 后面没有内容）
        // 匹配：```json\n、```json\n\n、```json 等未完成的标记
        fullResponse = fullResponse.replace(/```\s*(?:json|JSON|text|text)\s*\n?\s*$/gm, '');
        fullResponse = fullResponse.replace(/```\s*(?:json|JSON|text|text)\s*\n\s*$/gm, '');
        
        // 2. 匹配工具调用格式：{"tool":"xxx","params":{...}}（支持多行）
        const toolCallJsonPattern = /\{\s*"tool"\s*:\s*"[^"]+"\s*,\s*"params"\s*:\s*\{[\s\S]*?\}\s*\}/g;
        fullResponse = fullResponse.replace(toolCallJsonPattern, '');

        // 3. 移除包含工具调用的代码块（```json 或 ```text 包裹的，支持多行）
        // 只匹配包含 "tool" 和 "params" 字段的 JSON 代码块
        fullResponse = fullResponse.replace(/```(?:json|text|JSON)?\s*\{\s*"tool"\s*:\s*"[^"]+"\s*,\s*"params"\s*:\s*\{[\s\S]*?\}\s*\}\s*```/gi, '');
        
        // 4. 移除单独的工具调用 JSON 行（不在代码块中，支持多行）
        fullResponse = fullResponse.replace(/^\s*\{\s*"tool"\s*:\s*"[^"]+"\s*,\s*"params"\s*:\s*\{[\s\S]*?\}\s*\}\s*$/gm, '');
        
        // 5. 清理行尾的未完成代码块标记（防止前端渲染错误）
        // 匹配行尾的 ```json、```JSON、```text 等
        fullResponse = fullResponse.replace(/\s*```\s*(?:json|JSON|text|text)\s*$/gm, '');
        fullResponse = fullResponse.replace(/\n\s*```\s*(?:json|JSON|text|text)\s*\n?$/gm, '\n');

        // Fallback：如果未解析出工具调用，尝试从整体文本中抽取首个 JSON 对象再解析
        if (!toolCalls || toolCalls.length === 0) {
          try {
            // 粗略提取第一个花括号包裹的 JSON 片段
            const jsonMatch = fullResponse.match(/\{\s*"tool"\s*:\s*"[^"]+"\s*,[\s\S]*?\}/m);
            if (jsonMatch) {
              const raw = jsonMatch[0];
              const parsed = JSON.parse(raw);
              if (parsed.tool) {
                toolCalls = [
                  {
                    id: `call_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
                    type: 'function',
                    function: {
                      name: parsed.tool,
                      arguments: JSON.stringify(parsed.params || {})
                    }
                  }
                ];
                logger.debug('local-service', 'chatStream.toolCalls.fallback', '通过 fallback 从全文解析到工具调用', {
                  traceId: requestTraceId,
                  tool: parsed.tool
                });
              }
            }
          } catch (err: any) {
            logger.warn('local-service', 'chatStream.toolCalls.fallback.failed', 'fallback 解析工具调用失败', {
              traceId: requestTraceId,
              error: err.message
            });
          }
        }
        
        if (toolCalls.length === 0) {
          // 没有工具调用，结束循环
          break;
        }
        
        // 执行工具调用
        const toolNames = toolCalls.map((tc: any) => tc.function.name);
        allToolCalls.push(...toolNames);
        
        // 记录工具调用历史（用于死循环检测）
        toolCallHistory.push({
          round: currentRound,
          toolNames,
          timestamp: Date.now()
        });
        
        // 限制历史记录大小
        if (toolCallHistory.length > 5) {
          toolCallHistory.shift();
        }
        
        logger.info('local-service', 'chatStream.toolCalls.detected', `检测到工具调用`, {
          toolCallCount: toolCalls.length,
          tools: toolNames,
          round: currentRound
        }, requestTraceId);
        
        // 将 LLM 的响应添加到消息历史
        messages.push({
          role: 'assistant',
          content: fullResponse
        });
        
        // 执行工具调用
        const toolResponses = await toolCallOrchestrator.executeRound(toolCalls, toolContext);
        
        // 将工具调用结果添加到消息历史
        for (const toolResponse of toolResponses) {
          let followUpInstruction = '';
          
          // 如果是代码生成场景，特别强调需要调用 apply_code_changes
          if (intentResult.type === IntentType.GENERATE || intentResult.type === IntentType.MODIFY) {
            if (toolResponse.name !== 'apply_code_changes') {
              followUpInstruction = `\n\n⚠️ 重要：如果你已经生成了 diff 格式的代码，必须立即调用 apply_code_changes 工具来实际创建文件。不能只返回文本，必须实际创建文件。`;
            } else {
              followUpInstruction = `\n\n✅ 文件已创建。请确认创建成功，并告知用户。`;
            }
          }
          
          messages.push({
            role: 'user',
            content: `工具 ${toolResponse.name} 的执行结果：\n${toolResponse.content}\n\n请基于工具执行结果继续分析和回答。如果需要修改代码，请生成 diff 格式的代码变更。${followUpInstruction}`
          });
        }
        
        // 通知前端工具调用完成
        const toolCallsData = {
          type: 'tool_calls_completed',
          toolCalls: toolCalls.map((tc: any) => ({ name: tc.function.name, id: tc.id })),
          responses: toolResponses.map(tr => ({ name: tr.name, success: !tr.content.startsWith('错误：') }))
        };
        
        logger.info('local-service', 'chatStream.toolCalls.completed', '工具调用完成，通知前端', {
          round: currentRound,
          toolCallsCount: toolCalls.length,
          toolNames: toolCalls.map((tc: any) => tc.function.name),
          successCount: toolResponses.filter(tr => !tr.content.startsWith('错误：')).length
        }, requestTraceId);
        
        res.write(`data: ${JSON.stringify(toolCallsData)}\n\n`);
        if ((res as any).flush) {
          (res as any).flush();
        }
        
        currentRound++;
        
        // 工具调用循环继续，直到 LLM 不再返回工具调用或明确结束
      }
      
      logger.info('local-service', 'chatStream.sse.completed', '流式数据发送完成', {
        chunkCount: finalChunkCount,
        totalContentLength: finalTotalContentLength,
        duration: Date.now() - startTime,
        toolCallRounds: currentRound
      }, chatRequest.traceId);
      
      // ========== 保存对话到 Topic ==========
      if (currentTopic && fullResponse) {
        try {
          topicManager.addMessage(currentUserId, currentTopic.topicId, 'assistant', fullResponse);
          logger.info('local-service', 'topic.message.saved', 'AI 回复已保存到 Topic', {
            topicId: currentTopic.topicId,
            responseLength: fullResponse.length
          });
        } catch (error: any) {
          logger.warn('local-service', 'topic.message.save.failed', '保存 AI 回复到 Topic 失败', {
            error: error.message
          });
        }
      }
      
      // 保存交互历史
      try {
        // 导入类型定义
        type InteractionHistory = {
          timestamp: string;
          message: string;
          intent?: string;
          toolsUsed?: string[];
          responseLength?: number;
          userSatisfaction?: number;
          methodology?: string;
        };
        const interaction: InteractionHistory = {
          timestamp: new Date().toISOString(),
          message,
          intent: intentResult.type,
          toolsUsed: allToolCalls,
          responseLength: finalTotalContentLength,
          methodology: explicitMethodology || (intentResult as any).methodology
        };
        userDataStore.appendInteractionHistory(currentUserId, interaction);
        
        logger.info('local-service', 'interaction.saved', '交互历史已保存', {
          traceId: requestTraceId,
          userId: currentUserId,
          historyLength: interactionHistory.length + 1,
          toolsUsed: allToolCalls.length
        });
      } catch (error: any) {
        logger.warn('local-service', 'interaction.save.failed', '保存交互历史失败', {
          traceId: requestTraceId,
          error: error.message
        });
      }

      // 轻量纠偏：若检测到非规范输出，追加一条纠偏提示（不打断主内容）
      // 触发条件：
      // 1) 有文件元信息但无 diff（高概率 CodeGen 违规）
      // 2) 明显 CodeGen 请求，但无 diff 或无自检
      const formatMode = getFormatCorrectionMode(req);
      const needsCorrection =
        formatMode !== 'off' &&
        (
          (!sawDiffFence && sawFileMeta) ||
          (likelyCodeGen && (!sawDiffFence || !sawSelfCheck))
        );
      if (needsCorrection) {
        const tips: string[] = [];
        if (!sawDiffFence && sawOrdinaryFence) {
          tips.push('检测到普通代码块，但未使用 ```diff。');
        }
        if (!sawFileMeta) {
          tips.push('缺少“语言：/文件：”元信息（需要作为代码块外的纯文本行）。');
        }
        if (sawAbsolutePath) {
          tips.push('检测到可能的绝对路径，请转换为相对路径并统一使用正斜杠 /。');
        }
        if (!sawSelfCheck && likelyCodeGen) {
          tips.push('缺少“格式自检：”行，请在回复末尾添加自检（产出文件数、是否全部为diff、是否存在普通代码块、路径是否为相对/正斜杠）。');
        }
        const correctionText =
`[格式纠偏]
${tips.map((t, i) => `${i + 1}. ${t}`).join('\n')}
请按以下格式重写（示例）：
语言：Python
文件：src/order/service.py
\`\`\`diff
diff --git a/src/order/service.py b/src/order/service.py
--- /dev/null
+++ b/src/order/service.py
\n+# 在此处按需添加实现……
\`\`\`
格式自检：本次产出N个文件，全部为diff；未使用普通代码块；路径均为相对/正斜杠
`;
        res.write(`data: ${JSON.stringify({ content: `\n\n${correctionText}` })}\n\n`);
        if ((res as any).flush) {
          (res as any).flush();
        }
      }
      
      // 发送完成标记
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      if ((res as any).flush) {
        (res as any).flush();
      }
      res.end();
    } catch (streamError: any) {
      logger.error('local-service', 'chatStream.stream.error', streamError.message || 'Unknown stream error', {
        traceId: chatRequest.traceId,
        code: streamError.code,
        errorType: streamError.constructor?.name || 'Unknown',
        stack: streamError.stack,
        chunkCount: finalChunkCount,
        totalContentLength: finalTotalContentLength,
        duration: Date.now() - startTime
      });
      
      // 确保以 SSE 格式发送错误
      if (!res.headersSent) {
        // 如果响应头还没发送，先设置 SSE 响应头
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.write(': connected\n\n');
      }
      
      // 发送错误消息
      const errorMessage = streamError.message || 'Unknown error';
      res.write(`data: ${JSON.stringify({ error: errorMessage })}\n\n`);
      if ((res as any).flush) {
        (res as any).flush();
      }
      res.end();
    }
  } catch (error: any) {
    const duration = Date.now() - startTime;
    logger.error('local-service', 'chatStream.api.error', error.message || 'Unknown error', {
      traceId: requestTraceId,
      code: error.code,
      errorType: error.constructor?.name || 'Unknown',
      stack: error.stack,
      duration,
      requestBody: {
        messageLength: req.body.message?.length || 0,
        hasHistory: !!req.body.history,
        model: req.body.model,
        prompt: req.body.prompt || req.body.mode
      }
    });
    
    // 确保以 SSE 格式发送错误
    if (!res.headersSent) {
      // 如果响应头还没发送，先设置 SSE 响应头
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.write(': connected\n\n');
    }
    
    // 发送错误消息（SSE 格式）
    const errorMessage = error.message || 'Unknown error';
    res.write(`data: ${JSON.stringify({ error: errorMessage })}\n\n`);
    if ((res as any).flush) {
      (res as any).flush();
    }
    res.end();
  }
});

// 配置管理 API
app.get('/config', async (req: Request, res: Response) => {
  try {
    const config = await configManager.load();
    res.json({ config });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/config', async (req: Request, res: Response) => {
  try {
    const { updates } = req.body;
    const validation = configManager.validateConfig(updates);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.errors.join('; ') });
    }
    await configManager.updateConfig(updates);
    serviceConfig = await configManager.load();
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 检查 ChromaDB 状态
app.get('/config/chromadb/status', async (req: Request, res: Response) => {
  try {
    const config = await configManager.load();
    if (!config.chromadb.enabled) {
      return res.json({ available: false, error: 'ChromaDB is disabled' });
    }

    // 尝试连接 ChromaDB
    const axios = require('axios');
    const testUrl = `http://${config.chromadb.host}:${config.chromadb.port}/api/v2/heartbeat`;
    try {
      const response = await axios.get(testUrl, { timeout: 3000 });
      res.json({ available: response.status === 200 });
    } catch (error: any) {
      res.json({ available: false, error: error.message });
    }
  } catch (error: any) {
    res.status(500).json({ available: false, error: error.message });
  }
});

// 检查 Ollama 服务状态
app.get('/llm/status', async (req: Request, res: Response) => {
  try {
    const config = await configManager.load();
    // 确保 ollamaClient 已初始化
    if (!ollamaClient) {
      ollamaClient = getOllamaClient({
        baseURL: config.ollama.baseURL,
        defaultModel: config.ollama.defaultModel,
        timeout: config.ollama.timeout
      });
    }
    const available = await ollamaClient.isAvailable();
    const models = available ? await ollamaClient.listModels() : [];
    res.json({
      available,
      models,
      defaultModel: config.ollama.defaultModel,
      baseURL: config.ollama.baseURL
    });
  } catch (error: any) {
    res.status(500).json({
      available: false,
      error: error.message || 'Unknown error'
    });
  }
});

// 分析项目结构
app.get('/fs/project-structure', async (req: Request, res: Response) => {
  try {
    const structure = await analyzeProjectStructure(WORKSPACE_ROOT);
    res.json(structure);
  } catch (error: any) {
    res.status(500).json({
      error: error.message || 'Unknown error'
    });
  }
});

// 路径建议
app.post('/fs/suggest-path', async (req: Request, res: Response) => {
  try {
    const { fileName, fileType } = req.body;
    if (!fileName) {
      return res.status(400).json({ error: 'fileName is required' });
    }
    
    const inferredType = fileType || inferFileType(fileName);
    const suggestions = await suggestPath(fileName, inferredType, WORKSPACE_ROOT);
    
    res.json({ suggestions });
  } catch (error: any) {
    res.status(500).json({
      error: error.message || 'Unknown error'
    });
  }
});

// 验证路径约定
app.post('/fs/validate-path', async (req: Request, res: Response) => {
  try {
    const { path: filePath } = req.body;
    if (!filePath) {
      return res.status(400).json({ error: 'path is required' });
    }
    
    const validation = await validatePathConvention(filePath, WORKSPACE_ROOT);
    res.json(validation);
  } catch (error: any) {
    res.status(500).json({
      error: error.message || 'Unknown error'
    });
  }
});

app.post('/project/snapshot', async (req: Request, res: Response) => {
  try {
    const { save = true, outputPath, workspaceRoot: requestedRoot } = req.body || {};
    const { root: normalizedRoot, valid } = await resolveWorkspaceRoot(requestedRoot);
    if (!valid) {
      return res.status(400).json({ error: `Workspace root not accessible: ${normalizedRoot}` });
    }

    const snapshot = await generateProjectSnapshot(normalizedRoot);
    let savedTo: string | undefined;
    if (save) {
      savedTo = await saveProjectSnapshot(snapshot, normalizedRoot, outputPath);
    }
    res.json({
      snapshot,
      savedTo
    });
  } catch (error: any) {
    res.status(500).json({
      error: error.message || 'Unknown error'
    });
  }
});

// 获取状态码
function getStatusCode(code: string): number {
  const statusMap: Record<string, number> = {
    'BadRequest': 400,
    'Forbidden': 403,
    'Timeout': 408,
    'Conflict': 409,
    'InternalError': 500
  };
  return statusMap[code] || 500;
}

// 纠偏模式：off 关闭；tip 仅提示；strict 严格提示（保留为将来扩展）
type FormatCorrectionMode = 'off' | 'tip' | 'strict';

function parseFormatMode(input: any): FormatCorrectionMode | null {
  if (input === undefined || input === null) return null;
  const val = String(input).toLowerCase().trim();
  if (['off', 'none', 'disable', 'disabled', '0', 'false'].includes(val)) return 'off';
  if (['strict'].includes(val)) return 'strict';
  if (['tip', 'warn', 'on', 'true', '1'].includes(val)) return 'tip';
  return null;
}

function getFormatCorrectionMode(req: Request): FormatCorrectionMode {
  const fromHeader = parseFormatMode(req.header('x-format-correction'));
  // 兼容布尔开关 formatStrict，true 等价 strict
  const fromBodyStrict = req.body?.formatStrict === true ? 'strict' : null;
  const fromBodyMode = parseFormatMode(req.body?.formatCorrectionMode);
  const fromEnv = parseFormatMode(process.env.FORMAT_CORRECTION_MODE) || 'off';
  return (fromHeader || (fromBodyStrict as FormatCorrectionMode | null) || fromBodyMode || fromEnv) as FormatCorrectionMode;
}

/**
 * 检测用户消息中明确的方法论要求
 */
function detectExplicitMethodology(message: string): string | undefined {
  // 检测明确的方法论要求（支持所有预定义的方法论）
  const methodologyKeywords: Record<string, string[]> = {
    'PDCA': ['pdca', 'plan-do-check-act', '计划-执行-检查-改进'],
    '5W2H': ['5w2h', '5w', 'what-why-who-when-where-how'],
    'Agile': ['agile', '敏捷', '敏捷开发'],
    'Waterfall': ['waterfall', '瀑布', '瀑布模型'],
    'TDD': ['tdd', 'test-driven', '测试驱动'],
    'BDD': ['bdd', 'behavior-driven', '行为驱动'],
    'DevOps': ['devops', '持续集成', '持续部署'],
    'Lean': ['lean', '精益', '精益开发'],
    'Six Sigma': ['six sigma', '六西格玛', 'dmaic'],
    'Design Thinking': ['design thinking', '设计思维', '设计思考']
  };

  const messageLower = message.toLowerCase();
  
  for (const [methodologyId, keywords] of Object.entries(methodologyKeywords)) {
    for (const keyword of keywords) {
      // 检测明确要求模式
      const patterns = [
        new RegExp(`使用\\s*${keyword}`, 'i'),
        new RegExp(`按照\\s*${keyword}`, 'i'),
        new RegExp(`采用\\s*${keyword}`, 'i'),
        new RegExp(`用\\s*${keyword}`, 'i'),
        new RegExp(`${keyword}\\s*方法`, 'i')
      ];
      
      for (const pattern of patterns) {
        if (pattern.test(messageLower)) {
          return methodologyId;
        }
      }
    }
  }
  
  return undefined;
}

/**
 * 估算任务复杂度
 */
function estimateComplexity(message: string, intentResult: any): 'low' | 'medium' | 'high' {
  const messageLower = message.toLowerCase();
  
  // 高复杂度关键词
  const highComplexityKeywords = [
    '重构', '架构', '系统', '大型', '复杂', '完整', '全面',
    'refactor', 'architecture', 'system', 'large', 'complex', 'complete', 'comprehensive'
  ];
  
  // 低复杂度关键词
  const lowComplexityKeywords = [
    '简单', '快速', '小', '基础', '基本', '添加', '修改',
    'simple', 'quick', 'small', 'basic', 'add', 'modify'
  ];
  
  // 检查高复杂度
  if (highComplexityKeywords.some(kw => messageLower.includes(kw))) {
    return 'high';
  }
  
  // 检查低复杂度
  if (lowComplexityKeywords.some(kw => messageLower.includes(kw))) {
    return 'low';
  }
  
  // 根据意图类型推断
  if (intentResult.type === IntentType.GENERATE || intentResult.type === IntentType.MODIFY) {
    return 'medium';
  }
  
  return 'medium';
}

/**
 * 根据意图类型构建约束提示
 */
function buildIntentConstraint(intent: IntentType): string {
  const intentLabelMap: Record<IntentType, string> = {
    [IntentType.QUERY]: 'Asking（系统初判：查询）',
    [IntentType.ANALYZE]: 'Asking（系统初判：分析）',
    [IntentType.GENERATE]: 'CodeGen（系统初判：生成）',
    [IntentType.MODIFY]: 'CodeGen（系统初判：修改）',
    [IntentType.OTHER]: 'Asking（系统初判：其它）'
  };

  const label = intentLabelMap[intent] ?? 'Asking（系统初判：其它）';

  return `\n\n## 系统初判意图：${label}\n` +
    `- 上述初判仅供参考，请严格按照系统提示词中的“意图识别”步骤，自行分析用户需求。\n` +
    `- 你必须在回答开头输出你最终确认的意图（例如：意图类型：CodeGen）。\n` +
    `- 如发现初判与实际不符，请以你的判断为准，并在思维过程里说明理由。\n`;
}

async function buildWorkspaceContext(
  workspaceRoot: string,
  openFiles?: Array<{ path: string; content: string; language?: string }>
): Promise<string> {
  let context = `\n\n## 当前工作区信息\n`;
  context += `- 工作区根目录：${workspaceRoot}\n`;
  context += `- **所有路径都必须是相对于此目录的相对路径**\n`;
  context += `- **路径必须统一使用正斜杠作为分隔符**（不要使用反斜杠）\n`;
  context += `- **禁止使用绝对路径**（如 E:\\xxx、C:\\xxx、E:/xxx、C:/xxx）\n`;
  context += `- **即使用户在问题中提供了绝对路径，也必须将其转换为相对路径**\n`;
  context += `\n### 路径转换规则\n`;
  context += `1. **如果文件在工作区根目录下**：\n`;
  context += `   - 绝对路径：E:\\qoderTest\\test\\1.py\n`;
  context += `   - 工作区：E:\\qoderTest\\test\n`;
  context += `   - 相对路径：1.py 或 ./1.py（**不是** ../1.py）\n`;
  context += `\n`;
  context += `2. **如果文件在工作区子目录下**：\n`;
  context += `   - 绝对路径：E:\\qoderTest\\test\\src\\app.py\n`;
  context += `   - 工作区：E:\\qoderTest\\test\n`;
  context += `   - 相对路径：src/app.py\n`;
  context += `\n`;
  context += `3. **路径转换方法**：\n`;
  context += `   - 从绝对路径中移除工作区根目录部分\n`;
  context += `   - 如果文件就在工作区根目录，直接使用文件名\n`;
  context += `   - 如果文件在子目录，保留子目录路径\n`;
  context += `   - 将反斜杠替换为正斜杠\n`;
  context += `   - **绝对不要使用 ../ 来访问工作区内的文件**\n`;

  // 添加当前打开的文件信息
  if (openFiles && openFiles.length > 0) {
    context += `\n### 当前打开的文件（${openFiles.length} 个）\n`;
    for (const file of openFiles) {
      const relativePath = file.path.replace(workspaceRoot, '').replace(/^[\\/]/, '');
      context += `\n#### 文件：${relativePath}\n`;
      if (file.language) {
        context += `- 语言：${file.language}\n`;
      }
      if (file.content) {
        const contentPreview = file.content.length > 2000 
          ? file.content.slice(0, 2000) + '\n... (文件内容较长，已截断)'
          : file.content;
        context += `- 文件内容：\n\`\`\`${file.language || ''}\n${contentPreview}\n\`\`\`\n`;
      }
    }
    context += `\n**注意**：以上是用户当前正在查看/编辑的文件，这些文件的内容和上下文对理解用户需求非常重要。\n`;
  }

  // 实时读取文件系统，确保信息始终同步
  // 不再依赖快照，直接读取当前文件系统状态
  try {
    const fs = require('fs');
    const { findFiles } = require('./modules/fs/pathHelper');
    
    // 读取项目基本信息
    const pkgPath = path.join(workspaceRoot, 'package.json');
    let projectName = '未设置';
    let projectVersion = '未设置';
    let depsCount = { dependencies: 0, devDependencies: 0 };
    let lockFiles: string[] = [];
    
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        projectName = pkg.name || '未设置';
        projectVersion = pkg.version || '未设置';
        depsCount = {
          dependencies: pkg.dependencies ? Object.keys(pkg.dependencies).length : 0,
          devDependencies: pkg.devDependencies ? Object.keys(pkg.devDependencies).length : 0
        };
      } catch (error) {
        logger.warn('local-service', 'workspaceContext.packageJson.readFailed', '读取 package.json 失败', { error });
      }
    }
    
    // 检查锁文件
    ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'].forEach((file) => {
      if (fs.existsSync(path.join(workspaceRoot, file))) {
        lockFiles.push(file);
      }
    });
    
    // 实时读取文件列表
    const DEFAULT_IGNORES = ['**/node_modules/**', '**/.git/**', '**/.vscode/**', '**/.idea/**', '**/dist/**', '**/out/**'];
    let fileList: Array<{ path: string; size: number }> = [];
    let totalFiles = 0;
    
    try {
      // 使用 VS Code 的 findFiles API（如果可用）或递归读取目录
      const readDirRecursive = (dir: string, baseDir: string): string[] => {
        const files: string[] = [];
        try {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
            
            // 跳过忽略的目录
            const shouldIgnore = DEFAULT_IGNORES.some(ignore => {
              const pattern = ignore.replace(/\*\*/g, '.*').replace(/\//g, '[\\\\/]');
              return new RegExp(pattern).test(relPath);
            });
            
            if (shouldIgnore) continue;
            
            if (entry.isFile()) {
              files.push(relPath);
            } else if (entry.isDirectory()) {
              files.push(...readDirRecursive(fullPath, baseDir));
            }
          }
        } catch (error) {
          // 忽略无法访问的目录
        }
        return files;
      };
      
      const allFiles = readDirRecursive(workspaceRoot, workspaceRoot);
      totalFiles = allFiles.length;
      
      // 限制文件列表大小（避免上下文过长）
      const maxFileList = 2000;
      const filesToShow = allFiles.slice(0, maxFileList);
      
      for (const filePath of filesToShow) {
        try {
          const fullPath = path.join(workspaceRoot, filePath);
          const stats = fs.statSync(fullPath);
          if (stats.isFile()) {
            fileList.push({
              path: filePath,
              size: stats.size
            });
          }
        } catch (error) {
          // 忽略无法访问的文件
        }
      }
    } catch (error) {
      logger.warn('local-service', 'workspaceContext.fileList.readFailed', '读取文件列表失败', { error });
    }
    
    context += `\n### 项目环境信息（实时同步）\n`;
    context += `- 项目名称：${projectName}\n`;
    context += `- 项目版本：${projectVersion}\n`;
    context += `- 总文件数：${totalFiles}\n`;
    
    if (depsCount.dependencies > 0 || depsCount.devDependencies > 0) {
      context += `- npm 依赖：${depsCount.dependencies} 个，开发依赖：${depsCount.devDependencies} 个\n`;
    }
    
    if (lockFiles.length > 0) {
      context += `- 锁文件：${lockFiles.join('，')}\n`;
    }
    
    // 文件列表（实时读取）
    if (fileList.length > 0) {
      context += `\n### 项目文件列表（共 ${fileList.length} 个文件，实时读取）\n`;
      // 按目录分组显示
      const fileMap = new Map<string, string[]>();
      for (const file of fileList) {
        const dir = path.dirname(file.path) || '.';
        if (!fileMap.has(dir)) {
          fileMap.set(dir, []);
        }
        fileMap.get(dir)!.push(path.basename(file.path));
      }
      
      // 显示所有目录和文件
      const sortedDirs = Array.from(fileMap.entries())
        .sort((a, b) => {
          if (b[1].length !== a[1].length) {
            return b[1].length - a[1].length;
          }
          return a[0].localeCompare(b[0]);
        });
      
      for (const [dir, files] of sortedDirs) {
        const dirName = dir === '.' ? '根目录' : dir;
        const fileCount = files.length;
        const allFiles = files.sort().join('，');
        context += `- **${dirName}**（${fileCount} 个文件）：${allFiles}\n`;
      }
      
      if (totalFiles > fileList.length) {
        context += `\n- **注意**：文件列表已截断（显示前 ${fileList.length} 个，共 ${totalFiles} 个文件）。如需查看完整列表，可使用文件读取工具。\n`;
      }
    } else {
      context += `\n### 项目文件列表\n`;
      context += `- **注意**：无法读取文件列表。\n`;
    }
    
    return context;
  } catch (error: any) {
    logger.warn('local-service', 'workspaceContext.realTimeReadFailed', '实时读取文件系统失败，回退到快照', { error: error.message });
    // 如果实时读取失败，尝试使用快照作为后备
    const envSnapshot = await loadEnvSnapshot(workspaceRoot);
    if (envSnapshot && envSnapshot.project.fileList && envSnapshot.project.fileList.length > 0) {
      context += `\n### 项目环境信息（来自快照）\n`;
      context += `- 项目名称：${envSnapshot.project.name || '未设置'}\n`;
      context += `- 项目版本：${envSnapshot.project.version || '未设置'}\n`;
      context += `- 总文件数：${envSnapshot.summary.totalFiles}\n`;
      context += `\n### 项目文件列表（共 ${envSnapshot.project.fileList.length} 个文件）\n`;
      const fileMap = new Map<string, string[]>();
      for (const file of envSnapshot.project.fileList) {
        const dir = path.dirname(file.path) || '.';
        if (!fileMap.has(dir)) {
          fileMap.set(dir, []);
        }
        fileMap.get(dir)!.push(path.basename(file.path));
      }
      const sortedDirs = Array.from(fileMap.entries())
        .sort((a, b) => {
          if (b[1].length !== a[1].length) {
            return b[1].length - a[1].length;
          }
          return a[0].localeCompare(b[0]);
        });
      for (const [dir, files] of sortedDirs) {
        const dirName = dir === '.' ? '根目录' : dir;
        const fileCount = files.length;
        const allFiles = files.sort().join('，');
        context += `- **${dirName}**（${fileCount} 个文件）：${allFiles}\n`;
      }
      return context;
    }
  }

  // Fallback 到旧的快照系统
  const snapshot = await loadProjectSnapshot(workspaceRoot);
  if (snapshot) {
    context += `\n### 项目快照摘要\n${snapshot.summaryText}\n`;
    context += `- 主要语言：${
      snapshot.languages && snapshot.languages.length > 0
        ? snapshot.languages.map((lang) => `${lang.name}(${lang.fileCount})`).join('，')
        : '未检测到主要语言'
    }\n`;
    if (snapshot.dependencies?.npm) {
      context += `- npm 依赖 ${snapshot.dependencies.npm.dependencies.length} 个，开发依赖 ${snapshot.dependencies.npm.devDependencies.length} 个\n`;
    }
    if (snapshot.dependencies?.pip) {
      context += `- pip requirements ${snapshot.dependencies.pip.requirements.length} 条\n`;
    }
    if (snapshot.dependencies?.poetry) {
      context += `- poetry 依赖 ${snapshot.dependencies.poetry.dependencies.length} 个\n`;
    }
    if (snapshot.topDirectories && snapshot.topDirectories.length > 0) {
      const topDirs = snapshot.topDirectories
        .slice(0, 5)
        .map((dir) => `${dir.name}(文件${dir.fileCount}/目录${dir.directoryCount})`)
        .join('，');
      context += `- 主要目录：${topDirs}\n`;
    }
    if (snapshot.importantFiles && snapshot.importantFiles.length > 0) {
      context += `- 关键文件：${snapshot.importantFiles.slice(0, 5).join('，')}\n`;
    }
    return context;
  }

  context += `\n### 项目结构（默认）\n`;
  try {
    const projectStructure = await analyzeProjectStructure(workspaceRoot);
    context += `- 项目类型：${projectStructure.type}\n`;
    if (projectStructure.srcDir) {
      context += `- 源码目录：${projectStructure.srcDir}\n`;
    }
    if (projectStructure.componentsDir) {
      context += `- 组件目录：${projectStructure.componentsDir}\n`;
    }
    if (projectStructure.testDir) {
      context += `- 测试目录：${projectStructure.testDir}\n`;
    }
  } catch {
    context += '- 无法解析项目结构。\n';
  }

  return context;
}

// 启动服务器
app.listen(PORT, () => {
  logger.info('local-service', 'server.start', `本地服务已启动: http://localhost:${PORT}`, {
    port: PORT,
    workspaceRoot: WORKSPACE_ROOT
  });
});

