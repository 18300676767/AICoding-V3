/**
 * 日志模块（最小可用版本）
 */

export enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error'
}

export interface LogEntry {
  ts: string;
  level: LogLevel;
  traceId?: string;
  spanId?: string;
  module: string;
  event: string;
  msg: string;
  fields?: Record<string, any>;
}

/**
 * 结构化日志
 */
export function log(entry: LogEntry): void {
  const logLine = JSON.stringify(entry);
  console.log(logLine);
}

/**
 * 便捷方法
 */
export const logger = {
  debug: (module: string, event: string, msg: string, fields?: Record<string, any>) => {
    log({
      ts: new Date().toISOString(),
      level: LogLevel.DEBUG,
      module,
      event,
      msg,
      fields
    });
  },
  
  info: (module: string, event: string, msg: string, fields?: Record<string, any>, traceId?: string) => {
    log({
      ts: new Date().toISOString(),
      level: LogLevel.INFO,
      traceId,
      module,
      event,
      msg,
      fields
    });
  },
  
  warn: (module: string, event: string, msg: string, fields?: Record<string, any>, traceId?: string) => {
    log({
      ts: new Date().toISOString(),
      level: LogLevel.WARN,
      traceId,
      module,
      event,
      msg,
      fields
    });
  },
  
  error: (module: string, event: string, msg: string, fields?: Record<string, any>, traceId?: string) => {
    log({
      ts: new Date().toISOString(),
      level: LogLevel.ERROR,
      traceId,
      module,
      event,
      msg,
      fields
    });
  }
};

