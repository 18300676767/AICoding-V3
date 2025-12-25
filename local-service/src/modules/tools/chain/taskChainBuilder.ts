/**
 * 任务链构建器
 * 根据用户意图和上下文，自动构建工具调用任务链
 * 替代在提示词中硬编码工具调用顺序
 */

import * as path from 'path';
import { IntentResult, IntentType } from '../../intent/intentDetector';
import { ToolDefinition } from '../types';
import { toolRegistry } from '../registry';
import { toolRecommender } from '../recommender';
import { logger } from '../../observability/logger';

/**
 * 任务链节点
 */
export interface TaskNode {
  tool: ToolDefinition;
  params: Record<string, any>;
  reason: string;        // 为什么需要这个工具
  required: boolean;     // 是否必需
  dependsOn?: string[];  // 依赖的其他任务节点ID
}

/**
 * 任务链
 */
export interface TaskChain {
  nodes: TaskNode[];
  executionOrder: string[]; // 节点执行顺序（基于依赖关系）
}

/**
 * 任务链构建器
 */
export class TaskChainBuilder {
  /**
   * 构建任务链
   */
  buildTaskChain(
    intent: IntentResult,
    context: {
      message: string;
      workspaceRoot: string;
      hasFilePath?: boolean;
      filePath?: string;
      isModification?: boolean;
      isExecution?: boolean; // 是否是执行命令的请求
    }
  ): TaskChain {
    const nodes: TaskNode[] = [];
    const nodeIdMap = new Map<string, string>(); // tool name -> node id

    // 获取工具推荐
    const recommendations = toolRecommender.recommendTools(intent, {
      hasFilePath: context.hasFilePath,
      filePath: context.filePath,
      isModification: context.isModification
    });

    // 检查是否是执行命令的请求
    const isExecution = this.isExecutionRequest(context.message);
    
    // 如果是执行命令，构建执行链
    if (isExecution) {
      return this.buildExecutionChain(context, recommendations);
    }

    // 检查是否是删除文件的请求
    const isDelete = this.isDeleteFileRequest(context.message);
    
    // 如果是删除文件，构建删除链
    if (isDelete) {
      return this.buildDeleteChain(context, recommendations);
    }

    // 根据意图类型构建任务链
    switch (intent.type) {
      case IntentType.GENERATE:
        return this.buildGenerateChain(context, recommendations);
      
      case IntentType.MODIFY:
        return this.buildModifyChain(context, recommendations);
      
      case IntentType.ANALYZE:
        return this.buildAnalyzeChain(context, recommendations);
      
      case IntentType.QUERY:
        return this.buildQueryChain(context, recommendations);
      
      default:
        return { nodes: [], executionOrder: [] };
    }
  }

  /**
   * 构建生成类任务链
   */
  private buildGenerateChain(
    context: { message: string; workspaceRoot: string; filePath?: string },
    recommendations: any[]
  ): TaskChain {
    const nodes: TaskNode[] = [];
    
    // 1. 必须先了解项目结构
    const listFilesTool = toolRegistry.get('list_files');
    if (listFilesTool) {
      nodes.push({
        tool: listFilesTool,
        params: { directory: '.', recursive: false },
        reason: '生成代码前必须了解项目结构，避免生成不相关的代码',
        required: true
      });
    }

    // 2. 读取项目入口文件（如果存在）
    const readFileTool = toolRegistry.get('read_file');
    if (readFileTool) {
      // 尝试读取常见的入口文件
      const entryFiles = this.detectEntryFiles(context.workspaceRoot);
      for (const entryFile of entryFiles) {
        nodes.push({
          tool: readFileTool,
          params: { filePath: entryFile },
          reason: `读取项目入口文件 ${entryFile}，了解技术栈和架构风格`,
          required: false,
          dependsOn: ['list_files'] // 依赖 list_files 的结果
        });
      }
    }

    // 3. 读取配置文件
    if (readFileTool) {
      const configFiles = this.detectConfigFiles(context.workspaceRoot);
      for (const configFile of configFiles) {
        nodes.push({
          tool: readFileTool,
          params: { filePath: configFile },
          reason: `读取配置文件 ${configFile}，了解项目依赖和配置`,
          required: false,
          dependsOn: ['list_files']
        });
      }
    }

    // 4. 搜索相似代码（可选）
    const searchCodeTool = toolRegistry.get('search_code');
    if (searchCodeTool && context.message) {
      // 从用户消息中提取关键词
      const keywords = this.extractKeywords(context.message);
      if (keywords.length > 0) {
        nodes.push({
          tool: searchCodeTool,
          params: { 
            query: keywords[0],
            maxResults: 5
          },
          reason: `搜索相似代码以保持一致性`,
          required: false,
          dependsOn: ['list_files']
        });
      }
    }

    // 注意：apply_code_changes 工具应该由 LLM 在生成代码后自动调用
    // 这里不强制添加到任务链中，因为：
    // 1. LLM 需要先生成 diff 格式代码
    // 2. 然后根据生成的代码调用 apply_code_changes
    // 3. 这个过程应该在提示词中明确要求，而不是硬编码在任务链中

    return this.buildExecutionOrder(nodes);
  }

  /**
   * 构建修改类任务链
   */
  private buildModifyChain(
    context: { message: string; filePath?: string; isModification?: boolean },
    recommendations: any[]
  ): TaskChain {
    const nodes: TaskNode[] = [];
    const readFileTool = toolRegistry.get('read_file');

    // 1. 必须读取要修改的文件
    if (readFileTool && context.filePath) {
      nodes.push({
        tool: readFileTool,
        params: { filePath: context.filePath },
        reason: '修改代码必须先读取现有文件内容',
        required: true
      });
    }

    // 2. 分析代码结构（如果是复杂修改）
    if (this.isComplexModification(context.message)) {
      const analyzeTool = toolRegistry.get('analyze_code_structure');
      if (analyzeTool && context.filePath) {
        nodes.push({
          tool: analyzeTool,
          params: { 
            filePath: context.filePath,
            includeDependencies: true
          },
          reason: '理解代码结构有助于正确修改',
          required: false,
          dependsOn: context.filePath ? ['read_file'] : undefined
        });
      }

      // 3. LLM深度理解（如果是重构/优化）
      if (this.needsDeepUnderstanding(context.message)) {
        const llmAnalyzeTool = toolRegistry.get('analyze_code_with_llm');
        if (llmAnalyzeTool && context.filePath) {
          nodes.push({
            tool: llmAnalyzeTool,
            params: { 
              filePath: context.filePath,
              analysisType: 'all'
            },
            reason: '深度理解代码设计意图，避免破坏现有设计',
            required: false,
            dependsOn: context.filePath ? ['read_file'] : undefined
          });
        }
      }
    }

    return this.buildExecutionOrder(nodes);
  }

  /**
   * 构建分析类任务链
   */
  private buildAnalyzeChain(
    context: { filePath?: string },
    recommendations: any[]
  ): TaskChain {
    const nodes: TaskNode[] = [];
    const readFileTool = toolRegistry.get('read_file');

    if (readFileTool && context.filePath) {
      nodes.push({
        tool: readFileTool,
        params: { filePath: context.filePath },
        reason: '分析代码必须先读取文件内容',
        required: true
      });

      const analyzeTool = toolRegistry.get('analyze_code_structure');
      if (analyzeTool) {
        nodes.push({
          tool: analyzeTool,
          params: { 
            filePath: context.filePath,
            includeDependencies: true
          },
          reason: '分析代码结构有助于理解代码组织',
          required: false,
          dependsOn: ['read_file']
        });
      }

      const llmAnalyzeTool = toolRegistry.get('analyze_code_with_llm');
      if (llmAnalyzeTool) {
        nodes.push({
          tool: llmAnalyzeTool,
          params: { 
            filePath: context.filePath,
            analysisType: 'all'
          },
          reason: '深度分析代码的设计意图和潜在问题',
          required: false,
          dependsOn: ['read_file']
        });
      }
    }

    return this.buildExecutionOrder(nodes);
  }

  /**
   * 构建查询类任务链
   */
  private buildQueryChain(
    context: { message: string; workspaceRoot: string; filePath?: string },
    recommendations: any[]
  ): TaskChain {
    const nodes: TaskNode[] = [];
    const readFileTool = toolRegistry.get('read_file');
    const listFilesTool = toolRegistry.get('list_files');
    const understandProjectTool = toolRegistry.get('understand_project');

    // 检查是否是查询项目相关信息的请求（功能、结构、技术栈等）
    const isProjectInfoQuery = this.isProjectInfoQuery(context.message);
    const isProjectStructureQuery = this.isProjectStructureQuery(context.message);
    
    // 如果是项目信息查询（功能、实现等），主动构建探索任务链
    if (isProjectInfoQuery) {
      // 1. 列出项目文件（必需）- Plan: 了解项目结构
      if (listFilesTool) {
        nodes.push({
          tool: listFilesTool,
          params: { directory: '.', recursive: false },
          reason: 'Plan: 了解项目根目录结构，识别项目类型',
          required: true
        });
      }

      // 2. 读取关键配置文件（必需）- Plan: 识别技术栈和依赖
      if (readFileTool) {
        const configFiles = this.detectConfigFiles(context.workspaceRoot);
        for (const configFile of configFiles) {
          nodes.push({
            tool: readFileTool,
            params: { filePath: configFile },
            reason: `Plan: 读取配置文件 ${configFile}，了解技术栈和项目依赖`,
            required: false,
            dependsOn: ['list_files']
          });
        }
      }

      // 3. 读取 README 或文档文件（可选）- Plan: 获取项目说明
      if (readFileTool) {
        const docFiles = ['README.md', 'README.txt', 'README', 'docs/README.md'];
        for (const docFile of docFiles) {
          nodes.push({
            tool: readFileTool,
            params: { filePath: docFile },
            reason: `Plan: 读取文档 ${docFile}，了解项目说明和功能描述`,
            required: false,
            dependsOn: ['list_files']
          });
        }
      }

      // 4. 使用项目理解工具（推荐）- Do: 深度分析项目
      if (understandProjectTool) {
        nodes.push({
          tool: understandProjectTool,
          params: {
            question: context.message,
            focusAreas: ['功能模块', '实现特性', '业务逻辑']
          },
          reason: 'Do: 使用项目理解工具深度分析项目功能和实现',
          required: false,
          dependsOn: ['list_files']
        });
      }

      // 5. 列出源代码目录（推荐）- Do: 探索功能模块
      if (listFilesTool) {
        const srcDirs = ['src', 'lib', 'app', 'components', 'modules', 'services'];
        for (const srcDir of srcDirs) {
          nodes.push({
            tool: listFilesTool,
            params: { directory: srcDir, recursive: true },
            reason: `Do: 探索 ${srcDir} 目录，识别功能模块`,
            required: false,
            dependsOn: ['list_files']
          });
        }
      }
    }
    // 如果是查询项目结构，必须先列出文件
    else if (isProjectStructureQuery && listFilesTool) {
      nodes.push({
        tool: listFilesTool,
        params: { directory: '.', recursive: true },
        reason: '查询项目文件集合必须先获取完整的文件列表',
        required: true
      });
    }

    // 如果指定了文件路径，读取文件
    if (readFileTool && context.filePath) {
      nodes.push({
        tool: readFileTool,
        params: { filePath: context.filePath },
        reason: '查询文件内容需要先读取文件',
        required: true
      });
    }

    return this.buildExecutionOrder(nodes);
  }

  /**
   * 判断是否是查询项目信息的请求（功能、实现、特性等）
   * 注意：此方法已废弃，应使用 LLM 进行意图识别
   * 保留此方法仅用于向后兼容和降级处理
   */
  private isProjectInfoQuery(message: string): boolean {
    // 降级处理：仅用于 LLM 不可用时的简单判断
    // 实际应该由 LLM 在意图识别阶段判断
    const normalized = message.toLowerCase();
    return normalized.includes('功能') || 
           normalized.includes('features') || 
           normalized.includes('review');
  }

  /**
   * 判断是否是查询项目结构的请求
   */
  private isProjectStructureQuery(message: string): boolean {
    const structureKeywords = [
      '汇总', '文件集合', '文件列表', '项目结构', '项目文件',
      '所有文件', '文件汇总', '文件目录', '项目目录',
      'summarize', 'list files', 'project structure', 'file collection',
      'all files', 'file summary', 'project files'
    ];
    return structureKeywords.some(kw => message.toLowerCase().includes(kw));
  }

  /**
   * 构建执行顺序（基于依赖关系）
   */
  private buildExecutionOrder(nodes: TaskNode[]): TaskChain {
    // 为每个节点分配ID
    const nodeIdMap = new Map<TaskNode, string>();
    nodes.forEach((node, index) => {
      const nodeId = `${node.tool.name}_${index}`;
      nodeIdMap.set(node, nodeId);
    });

    // 构建依赖图
    const dependencies = new Map<string, string[]>();
    nodes.forEach((node, index) => {
      const nodeId = `${node.tool.name}_${index}`;
      if (node.dependsOn) {
        dependencies.set(nodeId, node.dependsOn);
      }
    });

    // 拓扑排序
    const executionOrder = this.topologicalSort(nodes, nodeIdMap, dependencies);

    return {
      nodes,
      executionOrder
    };
  }

  /**
   * 拓扑排序
   */
  private topologicalSort(
    nodes: TaskNode[],
    nodeIdMap: Map<TaskNode, string>,
    dependencies: Map<string, string[]>
  ): string[] {
    const inDegree = new Map<string, number>();
    const graph = new Map<string, string[]>();

    // 初始化
    nodes.forEach((node, index) => {
      const nodeId = `${node.tool.name}_${index}`;
      inDegree.set(nodeId, 0);
      graph.set(nodeId, []);
    });

    // 构建图
    dependencies.forEach((deps, nodeId) => {
      deps.forEach(dep => {
        // 找到依赖的节点
        const depNode = nodes.find((n, i) => `${n.tool.name}_${i}` === dep || n.tool.name === dep);
        if (depNode) {
          const depNodeId = nodeIdMap.get(depNode);
          if (depNodeId) {
            graph.get(depNodeId)?.push(nodeId);
            inDegree.set(nodeId, (inDegree.get(nodeId) || 0) + 1);
          }
        }
      });
    });

    // 拓扑排序
    const queue: string[] = [];
    inDegree.forEach((degree, nodeId) => {
      if (degree === 0) {
        queue.push(nodeId);
      }
    });

    const result: string[] = [];
    while (queue.length > 0) {
      const nodeId = queue.shift()!;
      result.push(nodeId);

      graph.get(nodeId)?.forEach(neighbor => {
        const degree = inDegree.get(neighbor)! - 1;
        inDegree.set(neighbor, degree);
        if (degree === 0) {
          queue.push(neighbor);
        }
      });
    }

    return result;
  }

  /**
   * 检测入口文件
   */
  private detectEntryFiles(workspaceRoot: string): string[] {
    // 常见的入口文件
    const commonEntries = [
      'main.py', 'app.py', 'index.py',
      'index.js', 'app.js', 'main.js', 'server.js',
      'index.ts', 'app.ts', 'main.ts', 'server.ts',
      'main.go', 'main.rs', 'main.java'
    ];
    
    // 这里简化处理，实际应该检查文件是否存在
    return commonEntries;
  }

  /**
   * 检测配置文件
   */
  private detectConfigFiles(workspaceRoot: string): string[] {
    const commonConfigs = [
      'package.json', 'requirements.txt', 'pom.xml',
      'go.mod', 'Cargo.toml', 'build.gradle'
    ];
    
    return commonConfigs;
  }

  /**
   * 提取关键词
   */
  private extractKeywords(message: string): string[] {
    // 简单的关键词提取
    const words = message.toLowerCase().split(/\s+/);
    return words.filter(w => w.length > 3);
  }

  /**
   * 判断是否是复杂修改
   */
  private isComplexModification(message: string): boolean {
    const complexKeywords = ['重构', '优化', '改进', 'refactor', 'optimize', 'improve'];
    return complexKeywords.some(kw => message.toLowerCase().includes(kw));
  }

  /**
   * 判断是否需要深度理解
   */
  private needsDeepUnderstanding(message: string): boolean {
    const deepKeywords = ['重构', '架构', '设计', 'refactor', 'architecture', 'design'];
    return deepKeywords.some(kw => message.toLowerCase().includes(kw));
  }

  /**
   * 判断是否是执行命令的请求
   */
  private isExecutionRequest(message: string): boolean {
    const executionKeywords = [
      '运行', '执行', '启动', '运行命令', '执行命令',
      'run', 'execute', 'start', 'launch'
    ];
    return executionKeywords.some(kw => message.toLowerCase().includes(kw));
  }

  /**
   * 判断是否是删除文件的请求
   */
  private isDeleteFileRequest(message: string): boolean {
    const deleteKeywords = [
      '删除', '删除文件', '移除', '移除文件', '删除代码',
      'delete', 'delete file', 'remove', 'remove file', 'delete code'
    ];
    return deleteKeywords.some(kw => message.toLowerCase().includes(kw));
  }

  /**
   * 构建删除文件任务链
   */
  private buildDeleteChain(
    context: { message: string; workspaceRoot: string; filePath?: string },
    recommendations: any[]
  ): TaskChain {
    const nodes: TaskNode[] = [];
    const readFileTool = toolRegistry.get('read_file');
    const readDependencyGraphTool = toolRegistry.get('read_dependency_graph');
    const deleteFileTool = toolRegistry.get('delete_file');

    // 从消息中提取文件路径
    const filePathMatch = this.extractFilePath(context.message);
    const targetFilePath = context.filePath || filePathMatch;

    // 1. 必须先读取文件内容，了解文件作用（必需）
    if (readFileTool && targetFilePath) {
      nodes.push({
        tool: readFileTool,
        params: { filePath: targetFilePath },
        reason: '删除文件前必须先读取文件内容，了解文件的作用和重要性',
        required: true
      });
    }

    // 2. 检查文件依赖关系（可选，但建议）
    if (readDependencyGraphTool && targetFilePath) {
      nodes.push({
        tool: readDependencyGraphTool,
        params: { 
          filePath: targetFilePath,
          includeExternal: false,
          maxDepth: 2
        },
        reason: '检查文件依赖关系，确保删除不会影响其他文件',
        required: false,
        dependsOn: ['read_file']
      });
    }

    // 3. 执行删除（必需，需要 confirm=true）
    if (deleteFileTool && targetFilePath) {
      nodes.push({
        tool: deleteFileTool,
        params: {
          filePath: targetFilePath,
          confirm: true  // 明确设置 confirm=true
        },
        reason: '执行文件删除操作',
        required: true,
        dependsOn: ['read_file']  // 依赖读取文件的结果
      });
    }

    return this.buildExecutionOrder(nodes);
  }

  /**
   * 从消息中提取文件路径
   */
  private extractFilePath(message: string): string | undefined {
    // 尝试匹配文件路径模式
    // 例如："删除 test.py"、"删除 src/app.py"、"删除文件 test.py"
    const patterns = [
      /(?:删除|删除文件|移除|移除文件)\s+([a-zA-Z0-9_./\\-]+(?:\.[a-zA-Z0-9]+)?)/i,
      /(?:delete|delete file|remove|remove file)\s+([a-zA-Z0-9_./\\-]+(?:\.[a-zA-Z0-9]+)?)/i,
      /([a-zA-Z0-9_./\\-]+(?:\.[a-zA-Z0-9]+)?)\s*(?:文件)?\s*(?:删除|移除)/i
    ];

    for (const pattern of patterns) {
      const match = message.match(pattern);
      if (match && match[1]) {
        return match[1].replace(/\\/g, '/');
      }
    }

    return undefined;
  }

  /**
   * 构建执行命令任务链
   */
  private buildExecutionChain(
    context: { message: string; workspaceRoot: string; filePath?: string },
    recommendations: any[]
  ): TaskChain {
    const nodes: TaskNode[] = [];
    const listFilesTool = toolRegistry.get('list_files');
    const readFileTool = toolRegistry.get('read_file');
    const executeCommandTool = toolRegistry.get('execute_command');

    // 1. 先检查文件是否存在（如果需要运行特定文件）
    const fileMatch = context.message.match(/(\w+\.(py|js|ts|java|go|rs|cpp|c|exe|sh|bat))/i);
    if (fileMatch && listFilesTool) {
      nodes.push({
        tool: listFilesTool,
        params: { directory: '.', recursive: true },
        reason: '检查要运行的文件是否存在',
        required: false
      });
    }

    // 2. 读取文件内容（了解如何运行）
    if (fileMatch && readFileTool) {
      const fileName = fileMatch[1];
      nodes.push({
        tool: readFileTool,
        params: { filePath: fileName },
        reason: `读取文件 ${fileName}，了解如何运行`,
        required: false,
        dependsOn: ['list_files']
      });
    }

    // 3. 执行命令
    if (executeCommandTool) {
      // 从消息中提取命令
      const commandInfo = this.extractCommand(context.message, fileMatch?.[1]);
      
      nodes.push({
        tool: executeCommandTool,
        params: {
          command: commandInfo.command,
          args: commandInfo.args,
          cwd: '.'
        },
        reason: `执行命令运行 ${fileMatch?.[1] || '程序'}`,
        required: true,
        dependsOn: fileMatch ? ['read_file'] : undefined
      });
    }

    return this.buildExecutionOrder(nodes);
  }

  /**
   * 从消息中提取命令信息
   */
  private extractCommand(message: string, fileName?: string): { command: string; args: string[] } {
    const lowerMessage = message.toLowerCase();
    
    // 检测文件类型并确定命令
    if (fileName) {
      const ext = fileName.split('.').pop()?.toLowerCase();
      
      switch (ext) {
        case 'py':
          return { command: 'python', args: [fileName] };
        case 'js':
          return { command: 'node', args: [fileName] };
        case 'ts':
          return { command: 'ts-node', args: [fileName] };
        case 'java':
          return { command: 'java', args: [fileName.replace('.java', '')] };
        case 'go':
          return { command: 'go', args: ['run', fileName] };
        case 'rs':
          return { command: 'cargo', args: ['run'] };
        case 'sh':
          return { command: 'bash', args: [fileName] };
        case 'bat':
        case 'cmd':
          return { command: fileName, args: [] };
        default:
          return { command: fileName, args: [] };
      }
    }

    // 如果没有文件名，尝试从消息中提取命令
    // 例如："运行 python main.py" -> command: "python", args: ["main.py"]
    const runMatch = message.match(/(?:运行|执行|run|execute)\s+(\w+)(?:\s+(.+))?/i);
    if (runMatch) {
      return {
        command: runMatch[1],
        args: runMatch[2] ? runMatch[2].split(/\s+/) : []
      };
    }

    // 默认
    return { command: 'python', args: ['main.py'] };
  }
}

/**
 * 全局任务链构建器实例
 */
export const taskChainBuilder = new TaskChainBuilder();

