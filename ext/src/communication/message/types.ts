/**
 * 消息协议类型定义
 * 
 * 定义插件与服务之间的消息格式
 */

/**
 * 消息类型枚举
 */
export enum MessageType {
  // 请求类型
  REQUEST = 'request',
  RESPONSE = 'response',
  ERROR = 'error',
  EVENT = 'event',
  
  // 聊天相关
  CHAT_REQUEST = 'chat:request',
  CHAT_RESPONSE = 'chat:response',
  CHAT_STREAM = 'chat:stream',
  
  // 工具相关
  TOOL_EXECUTE = 'tool:execute',
  TOOL_RESULT = 'tool:result',
  
  // 文件相关
  FILE_READ = 'file:read',
  FILE_WRITE = 'file:write',
  FILE_LIST = 'file:list',
  
  // Todo 相关
  TODO_LIST = 'todo:list',
  TODO_UPDATE = 'todo:update',
  
  // 会话相关
  SESSION_CREATE = 'session:create',
  SESSION_CLOSE = 'session:close',
}

/**
 * 消息基础接口
 */
export interface BaseMessage {
  /** 消息 ID（唯一标识） */
  id: string;
  
  /** 消息类型 */
  type: MessageType | string;
  
  /** 时间戳 */
  timestamp: number;
  
  /** 追踪 ID（用于关联请求和响应） */
  traceId?: string;
}

/**
 * 请求消息
 */
export interface RequestMessage<T = any> extends BaseMessage {
  type: MessageType.REQUEST | MessageType.CHAT_REQUEST | MessageType.TOOL_EXECUTE | string;
  
  /** 请求数据 */
  data: T;
  
  /** 服务名称（local-service 或 remote-service） */
  service: 'local-service' | 'remote-service';
  
  /** 端点路径 */
  endpoint: string;
  
  /** HTTP 方法 */
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
}

/**
 * 响应消息
 */
export interface ResponseMessage<T = any> extends BaseMessage {
  type: MessageType.RESPONSE | MessageType.CHAT_RESPONSE | MessageType.TOOL_RESULT | string;
  
  /** 响应数据 */
  data: T;
  
  /** 是否成功 */
  success: boolean;
  
  /** 错误信息（如果失败） */
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  
  /** 元数据 */
  metadata?: Record<string, any>;
}

/**
 * 错误消息
 */
export interface ErrorMessage extends BaseMessage {
  type: MessageType.ERROR;
  
  /** 错误代码 */
  code: string;
  
  /** 错误消息 */
  message: string;
  
  /** 错误详情 */
  details?: any;
  
  /** 原始请求 ID（如果有） */
  requestId?: string;
}

/**
 * 事件消息
 */
export interface EventMessage<T = any> extends BaseMessage {
  type: MessageType.EVENT | string;
  
  /** 事件名称 */
  event: string;
  
  /** 事件数据 */
  payload: T;
}

/**
 * 流式消息
 */
export interface StreamMessage<T = any> extends BaseMessage {
  type: MessageType.CHAT_STREAM;
  
  /** 流式数据 */
  content: T;
  
  /** 是否完成 */
  done: boolean;
  
  /** 是否是最后一个块 */
  isLast?: boolean;
}

/**
 * 消息联合类型
 */
export type Message = RequestMessage | ResponseMessage | ErrorMessage | EventMessage | StreamMessage;

/**
 * 消息验证结果
 */
export interface MessageValidationResult {
  /** 是否有效 */
  valid: boolean;
  
  /** 错误信息（如果无效） */
  errors?: string[];
}

