/**
 * 工具参数验证器
 */

import { ToolDefinition, ParameterDefinition } from './types';

/**
 * 验证工具参数
 */
export function validateToolParameters(
  tool: ToolDefinition,
  params: Record<string, any>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // 检查必需参数
  for (const requiredParam of tool.parameters.required) {
    if (!(requiredParam in params) || params[requiredParam] === undefined) {
      errors.push(`Missing required parameter: ${requiredParam}`);
    }
  }

  // 验证参数类型和值
  for (const [paramName, paramValue] of Object.entries(params)) {
    const paramDef = tool.parameters.properties[paramName];
    if (!paramDef) {
      errors.push(`Unknown parameter: ${paramName}`);
      continue;
    }

    const validationError = validateParameterValue(paramName, paramValue, paramDef);
    if (validationError) {
      errors.push(validationError);
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * 验证单个参数值
 */
function validateParameterValue(
  paramName: string,
  value: any,
  paramDef: ParameterDefinition
): string | null {
  // 类型验证
  const typeError = validateType(paramName, value, paramDef.type);
  if (typeError) {
    return typeError;
  }

  // 枚举验证
  if (paramDef.enum && !paramDef.enum.includes(value)) {
    return `Parameter '${paramName}' must be one of: ${paramDef.enum.join(', ')}`;
  }

  // 数组元素验证
  if (paramDef.type === 'array' && Array.isArray(value) && paramDef.items) {
    for (let i = 0; i < value.length; i++) {
      const itemError = validateParameterValue(
        `${paramName}[${i}]`,
        value[i],
        paramDef.items
      );
      if (itemError) {
        return itemError;
      }
    }
  }

  // 对象属性验证
  if (paramDef.type === 'object' && typeof value === 'object' && paramDef.properties) {
    for (const [propName, propValue] of Object.entries(value)) {
      const propDef = paramDef.properties[propName];
      if (!propDef) {
        return `Unknown property '${propName}' in parameter '${paramName}'`;
      }
      const propError = validateParameterValue(
        `${paramName}.${propName}`,
        propValue,
        propDef
      );
      if (propError) {
        return propError;
      }
    }
  }

  return null;
}

/**
 * 验证类型
 */
function validateType(
  paramName: string,
  value: any,
  expectedType: ParameterDefinition['type']
): string | null {
  switch (expectedType) {
    case 'string':
      if (typeof value !== 'string') {
        return `Parameter '${paramName}' must be a string`;
      }
      break;
    case 'number':
      if (typeof value !== 'number' || isNaN(value)) {
        return `Parameter '${paramName}' must be a number`;
      }
      break;
    case 'boolean':
      if (typeof value !== 'boolean') {
        return `Parameter '${paramName}' must be a boolean`;
      }
      break;
    case 'array':
      if (!Array.isArray(value)) {
        return `Parameter '${paramName}' must be an array`;
      }
      break;
    case 'object':
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return `Parameter '${paramName}' must be an object`;
      }
      break;
  }
  return null;
}

