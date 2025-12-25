/**
 * Token 计数器
 * 估算文本的 Token 数量（用于判断上下文长度）
 */

/**
 * 简单的 Token 估算（1 token ≈ 4 字符，中文可能更少）
 * 这是一个粗略估算，实际应该使用模型的 tokenizer
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  
  // 简单估算：中文字符按 1.5 字符/token，英文按 4 字符/token
  const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  const otherChars = text.length - chineseChars;
  
  // 粗略估算
  const tokens = Math.ceil(chineseChars / 1.5 + otherChars / 4);
  return tokens;
}

/**
 * 检查上下文是否超出限制
 */
export function checkContextLimit(
  contextText: string,
  limitTokens: number = 32768, // qwen2.5:7b 的上下文长度
  threshold: number = 0.8
): { exceeds: boolean; currentTokens: number; limitTokens: number } {
  const currentTokens = estimateTokens(contextText);
  const thresholdTokens = Math.floor(limitTokens * threshold);
  
  return {
    exceeds: currentTokens >= thresholdTokens,
    currentTokens,
    limitTokens: thresholdTokens
  };
}

