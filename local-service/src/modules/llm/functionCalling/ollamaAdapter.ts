/**
 * Ollama Function Calling 适配器
 * 将工具定义转换为 Ollama 格式，解析工具调用
 */

import { ToolDefinition } from '../../tools/types';
import { FunctionCallingAdapter, FunctionCallingTool, ToolCall, ToolCallResponse } from './types';

/**
 * Ollama Function Calling 适配器实现
 * 
 * 注意：Ollama 的 Function Calling 支持可能因模型而异
 * 这里实现一个通用的适配器，支持通过 JSON 模式或文本指令的方式
 */
export class OllamaFunctionCallingAdapter implements FunctionCallingAdapter {
  /**
   * 将工具定义转换为 Ollama 格式
   * Ollama 可能不支持标准的 OpenAI Function Calling 格式
   * 这里转换为 JSON Schema 格式，在提示词中描述
   */
  convertTools(tools: ToolDefinition[]): FunctionCallingTool[] {
    return tools.map(tool => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: {
          type: 'object',
          properties: tool.parameters.properties || {},
          required: tool.parameters.required || []
        }
      }
    }));
  }

  /**
   * 将工具定义转换为文本格式（用于不支持 Function Calling 的模型）
   */
  convertToolsToText(tools: ToolDefinition[]): string {
    // 注意：此方法已不再使用，工具定义通过 Function Calling API 传递
    // 保留此方法仅用于向后兼容
    let text = '\n\n## 工具注册中心\n\n';
    text += `系统已为你配置了工具注册中心，你可以根据工具描述自主选择使用。\n\n`;
    for (const tool of tools) {
      text += `### ${tool.name}\n`;
      text += `- 描述：${tool.description}\n`;
      const props = tool.parameters.properties || {};
      if (Object.keys(props).length > 0) {
        text += `- 参数：\n`;
        for (const [key, value] of Object.entries(props)) {
          const prop = value as any;
          text += `  - ${key} (${prop.type || 'string'}): ${prop.description || ''}\n`;
        }
      }
      const required = tool.parameters.required || [];
      if (required.length > 0) {
        text += `- 必需参数：${required.join(', ')}\n`;
      }
      text += `\n`;
    }
    text += `\n**工具使用说明**：\n`;
    text += `- 工具调用通过 Function Calling API 自动执行，你只需要在需要时触发即可\n`;
    text += `- 工具执行结果会自动返回给你，你可以基于结果继续分析和回答\n`;
    text += `- 根据任务需求，自主选择合适的工具\n`;
    return text;
  }

  /**
   * 从 LLM 响应中解析工具调用
   * 支持多种格式：
   * 1. JSON 代码块中的工具调用
   * 2. 文本中的工具调用标记
   */
  parseToolCalls(response: any): ToolCall[] {
    const toolCalls: ToolCall[] = [];
    
    // 如果响应是字符串，尝试解析
    let content = '';
    if (typeof response === 'string') {
      content = response;
    } else if (response.content) {
      content = response.content;
    } else if (response.message) {
      content = response.message;
    }

    // 尝试从 JSON 代码块中提取工具调用（支持多种代码块格式）
    const jsonBlockRegexes = [
      /```json\s*([\s\S]*?)\s*```/gi,      // ```json ... ```
      /```JSON\s*([\s\S]*?)\s*```/gi,      // ```JSON ... ```
      /```\s*([\s\S]*?)\s*```/gi           // ``` ... ``` (通用代码块)
    ];
    
    for (const regex of jsonBlockRegexes) {
      let match;
      while ((match = regex.exec(content)) !== null) {
        try {
          const jsonText = match[1].trim();
          // 跳过明显不是 JSON 的内容（如包含大量中文说明）
          if (jsonText.length > 1000 || !jsonText.startsWith('{')) continue;
          
          const json = JSON.parse(jsonText);
          if (json.tool) {
            // 支持缺少 params 的情况（默认为空对象）
            const params = json.params || {};
            toolCalls.push({
              id: `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
              type: 'function',
              function: {
                name: json.tool,
                arguments: JSON.stringify(params)
              }
            });
          }
        } catch (e) {
          // 忽略解析错误
        }
      }
    }
    
    // 尝试从纯文本中提取 JSON 对象（不在代码块中）
    // 匹配格式：{"tool": "read_file", "params": {...}}
    const inlineJsonRegex = /\{\s*"tool"\s*:\s*"([^"]+)"\s*,\s*"params"\s*:\s*(\{[^}]*\})\s*\}/g;
    let inlineMatch;
    while ((inlineMatch = inlineJsonRegex.exec(content)) !== null) {
      try {
        const toolName = inlineMatch[1];
        const paramsText = inlineMatch[2];
        const params = JSON.parse(paramsText);
        
        toolCalls.push({
          id: `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          type: 'function',
          function: {
            name: toolName,
            arguments: JSON.stringify(params)
          }
        });
      } catch (e) {
        // 忽略解析错误
      }
    }

    // 尝试从文本中提取工具调用（格式：<tool_call name="read_file" params='{"filePath":"xxx"}' />）
    const toolCallRegex = /<tool_call\s+name=["']([^"']+)["']\s+params=["']([^"']+)["']\s*\/>/g;
    let toolCallMatch;
    while ((toolCallMatch = toolCallRegex.exec(content)) !== null) {
      try {
        const params = JSON.parse(toolCallMatch[2].replace(/&quot;/g, '"'));
        toolCalls.push({
          id: `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          type: 'function',
          function: {
            name: toolCallMatch[1],
            arguments: JSON.stringify(params)
          }
        });
      } catch (e) {
        // 忽略解析错误
      }
    }

    return toolCalls;
  }

  /**
   * 构建工具调用响应消息
   */
  buildToolResponse(callId: string, toolName: string, result: any): ToolCallResponse {
    let content = '';
    if (result.success) {
      if (typeof result.data === 'string') {
        content = result.data;
      } else {
        content = JSON.stringify(result.data, null, 2);
      }
    } else {
      content = `错误：${result.error || '工具执行失败'}`;
    }

    return {
      tool_call_id: callId,
      role: 'tool',
      name: toolName,
      content
    };
  }
}

