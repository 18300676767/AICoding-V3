/**
 * 内置工具导出和注册
 */

import { toolRegistry } from '../registry';
import { readFileTool } from './file/readFile';
import { listFilesTool } from './file/listFiles';
import { searchCodeTool } from './file/searchCode';
import { deleteFileTool } from './file/deleteFile';
import { createFileTool } from './file/createFile';
import { writeFileTool } from './file/writeFile';
import { backupFileTool } from './file/backupFile';
import { moveFileTool } from './file/moveFile';
import { readFileSummaryTool } from './file/readFileSummary';
import { applyCodeChangesTool } from './file/applyCodeChanges';
import { analyzeCodeStructureTool } from './analysis/analyzeCodeStructure';
import { analyzeCodeWithLLMTool } from './analysis/analyzeCodeWithLLM';
import { analyzeContextTool } from './analysis/analyzeContext';
import { readDependencyGraphTool } from './graph/readDependencyGraph';
import { readCallGraphTool } from './graph/readCallGraph';
import { understandProjectTool } from './project/understandProject';
import { analyzeProjectStructureTool } from './project/analyzeProjectStructure';
import { generateDocumentationTool } from './documentation/generateDocumentation';
import { executeCommandTool } from './exec/executeCommand';
import { clearCacheTool } from './cache/clearCache';

/**
 * 注册所有内置工具
 */
export function registerBuiltinTools(): void {
  // 文件操作工具
  toolRegistry.register(readFileTool);
  toolRegistry.register(listFilesTool);
  toolRegistry.register(searchCodeTool);
  toolRegistry.register(deleteFileTool);
  toolRegistry.register(createFileTool);
  toolRegistry.register(writeFileTool);
  toolRegistry.register(backupFileTool);
  toolRegistry.register(moveFileTool);
  toolRegistry.register(readFileSummaryTool);
  toolRegistry.register(applyCodeChangesTool);
  
  // 代码分析工具
  toolRegistry.register(analyzeCodeStructureTool);
  toolRegistry.register(analyzeCodeWithLLMTool);
  toolRegistry.register(analyzeContextTool);
  
  // 代码图谱工具
  toolRegistry.register(readDependencyGraphTool);
  toolRegistry.register(readCallGraphTool);
  
  // 项目理解工具
  toolRegistry.register(understandProjectTool);
  toolRegistry.register(analyzeProjectStructureTool);
  
  // 文档生成工具
  toolRegistry.register(generateDocumentationTool);
  
  // 命令执行工具
  toolRegistry.register(executeCommandTool);
  
  // 缓存管理工具
  toolRegistry.register(clearCacheTool);
}

