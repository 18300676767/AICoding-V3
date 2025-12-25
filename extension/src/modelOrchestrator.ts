import { v4 as uuidv4 } from 'uuid';
export interface WorkflowAction {
  type: string;
  resourceType?: 'file' | 'directory';
  path?: string;
  content?: string;
  language?: string;
  description?: string;
  title?: string;
}

const WORKFLOW_REGEX = /```workflow(?:-json)?\s*([\s\S]*?)```/gi;

export function registerModelHandlers() {
  // 预留位置，用于未来注册更多模型处理器
}

export function extractWorkflowFromText(message: string): { cleanedText: string; actions: WorkflowActionWithId[] } {
  const actions: WorkflowActionWithId[] = [];
  let cleanedText = message;

  cleanedText = cleanedText.replace(WORKFLOW_REGEX, (match, jsonBlock) => {
    try {
      const parsed = JSON.parse(jsonBlock.trim());
      const action = normalizeAction(parsed);
      if (action) {
        actions.push({ id: uuidv4(), ...action });
      }
    } catch (error) {
      // 忽略无法解析的块
    }
    return '';
  });

  return { cleanedText: cleanedText.trim(), actions };
}

export interface WorkflowActionWithId extends WorkflowAction {
  id: string;
}

function normalizeAction(raw: any): WorkflowAction | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const type = raw.type || raw.actionType;
  if (!type) {
    return null;
  }
  switch (type) {
    case 'create_resource':
      if (!raw.path) {
        return null;
      }
      return {
        type: 'create_resource',
        resourceType: raw.resourceType || raw.targetType || 'file',
        path: raw.path,
        content: typeof raw.content === 'string' ? raw.content : undefined,
        language: typeof raw.language === 'string' ? raw.language : undefined,
        description: typeof raw.description === 'string' ? raw.description : undefined,
        title: typeof raw.title === 'string' ? raw.title : undefined
      };
    default:
      return null;
  }
}
