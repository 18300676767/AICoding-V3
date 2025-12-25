/**
 * Mock 服务模块
 * 职责：读取 mock 配置，匹配用户问题并返回 mock 回答
 */

import * as fs from 'fs';
import * as path from 'path';

export interface MockConversation {
  id: string;
  question: string;
  answer: string;
}

export interface MockConfig {
  enabled: boolean;
  conversations: MockConversation[];
}

/**
 * 加载 mock 配置
 */
export function loadMockConfig(extensionUri: string): MockConfig | null {
  try {
    const configPath = path.join(extensionUri, 'src', 'conf', 'mock.conf');
    
    // 检查文件是否存在
    if (!fs.existsSync(configPath)) {
      console.warn('[MockService] Mock config file not found:', configPath);
      return null;
    }
    
    const configContent = fs.readFileSync(configPath, 'utf8');
    const config: MockConfig = JSON.parse(configContent);
    
    // 验证配置格式
    if (!config || typeof config.enabled !== 'boolean') {
      console.error('[MockService] Invalid mock config format: missing enabled field');
      return null;
    }
    
    if (!Array.isArray(config.conversations)) {
      console.error('[MockService] Invalid mock config format: conversations must be an array');
      return null;
    }
    
    console.log(`[MockService] Loaded mock config: enabled=${config.enabled}, conversations=${config.conversations.length}`);
    return config;
  } catch (error: any) {
    console.error('[MockService] Failed to load mock config:', error.message);
    if (error instanceof SyntaxError) {
      console.error('[MockService] JSON parse error - check mock.conf format');
    }
    return null;
  }
}

/**
 * 计算字符串相似度（改进的关键词匹配）
 */
function calculateSimilarity(question: string, mockQuestion: string): number {
  const q1 = question.toLowerCase().trim();
  const q2 = mockQuestion.toLowerCase().trim();
  
  // 完全匹配
  if (q1 === q2) {
    return 1.0;
  }
  
  // 包含匹配（调整权重，避免短字符串误匹配）
  if (q1.length > 10 && q2.length > 10) {
    if (q1.includes(q2) || q2.includes(q1)) {
      return 0.85;
    }
  }
  
  // 提取关键词（过滤掉常见停用词）
  const stopWords = new Set(['的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这']);
  
  const q1Words = q1.split(/\s+/).filter(w => w.length > 1 && !stopWords.has(w));
  const q2Words = q2.split(/\s+/).filter(w => w.length > 1 && !stopWords.has(w));
  
  if (q1Words.length === 0 || q2Words.length === 0) {
    return 0;
  }
  
  // 计算关键词匹配度
  let matchCount = 0;
  const matchedWords = new Set<string>();
  
  for (const word of q1Words) {
    if (q2Words.includes(word)) {
      matchedWords.add(word);
      matchCount++;
    }
  }
  
  // 使用 Jaccard 相似度：交集 / 并集
  const unionSize = new Set([...q1Words, ...q2Words]).size;
  const jaccardScore = unionSize > 0 ? matchedWords.size / unionSize : 0;
  
  // 使用关键词覆盖率
  const coverageScore = matchCount / Math.max(q1Words.length, q2Words.length);
  
  // 综合评分（加权平均）
  return jaccardScore * 0.6 + coverageScore * 0.4;
}

/**
 * 匹配最相似的 mock 对话
 */
export function findBestMatch(question: string, config: MockConfig): MockConversation | null {
  if (!config.enabled || !config.conversations || config.conversations.length === 0) {
    console.log('[MockService] Mock disabled or no conversations available');
    return null;
  }
  
  let bestMatch: MockConversation | null = null;
  let bestScore = 0;
  const scores: Array<{ id: string; score: number }> = [];
  
  for (const conv of config.conversations) {
    const score = calculateSimilarity(question, conv.question);
    scores.push({ id: conv.id, score });
    
    if (score > bestScore) {
      bestScore = score;
      bestMatch = conv;
    }
  }
  
  // 输出匹配日志（便于调试）
  console.log('[MockService] Match scores:', scores.map(s => `${s.id}:${s.score.toFixed(2)}`).join(', '));
  
  // 调整相似度阈值：降低到 0.2，提高匹配成功率
  if (bestScore < 0.2) {
    console.log(`[MockService] No match found (best score: ${bestScore.toFixed(2)} < 0.2)`);
    return null;
  }
  
  console.log(`[MockService] Matched: ${bestMatch?.id} with score: ${bestScore.toFixed(2)}`);
  return bestMatch;
}

/**
 * 模拟流式输出（逐词输出，根据词长度调整速度）
 */
export async function* mockStreamResponse(answer: string): AsyncGenerator<string, void, unknown> {
  // 按词分割，保留空格
  const words = answer.split(/(\s+)/);
  
  for (const word of words) {
    if (!word) {
      continue;
    }
    
    yield word;
    
    // 根据词长度调整延迟，模拟真实打字效果
    // 短词（1-3字符）：30ms，中等词（4-8字符）：50ms，长词（9+字符）：80ms
    const wordLength = word.trim().length;
    let delay = 30;
    
    if (wordLength > 8) {
      delay = 80;
    } else if (wordLength > 3) {
      delay = 50;
    }
    
    // 如果是换行或代码块标记，稍微延迟
    if (word.includes('\n') || word.includes('```')) {
      delay = 100;
    }
    
    await new Promise(resolve => setTimeout(resolve, delay));
  }
}

