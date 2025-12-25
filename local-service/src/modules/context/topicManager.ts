/**
 * Topic 管理器
 * 管理对话 Topic 的创建、切换、提炼
 */

import { v4 as uuidv4 } from 'uuid';
import { logger } from '../observability/logger';
import { ollamaClient } from '../llm/ollama';

export interface TopicSummary {
  topicId: string;
  coreQuestion: string;        // 核心问题/目标
  completedActions: string[]; // 已完成的动作
  unresolvedIssues: string[]; // 未解决的问题
  lastMessage?: {
    user: string;
    assistant: string;
  };
  createdAt: number;
  updatedAt: number;
}

export interface Topic {
  topicId: string;
  userId: string;
  workspaceRoot: string;
  createdAt: number;
  updatedAt: number;
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: number;
  }>;
  summary?: TopicSummary;
}

/**
 * Topic 管理器
 */
export class TopicManager {
  private topics: Map<string, Topic> = new Map();
  
  /**
   * 生成 TopicId
   */
  generateTopicId(userId: string): string {
    return `topic-${userId}-${Date.now()}-${uuidv4().substring(0, 8)}`;
  }
  
  /**
   * 创建新 Topic
   */
  createTopic(userId: string, workspaceRoot: string, initialMessage?: string): Topic {
    const topicId = this.generateTopicId(userId);
    const now = Date.now();
    
    const topic: Topic = {
      topicId,
      userId,
      workspaceRoot,
      createdAt: now,
      updatedAt: now,
      messages: initialMessage ? [{
        role: 'user',
        content: initialMessage,
        timestamp: now
      }] : []
    };
    
    const key = `${userId}:${topicId}`;
    this.topics.set(key, topic);
    
    logger.info('context.topic', 'topic.created', '新 Topic 已创建', {
      topicId,
      userId,
      workspaceRoot
    });
    
    return topic;
  }
  
  /**
   * 获取当前 Topic（最新创建的）
   */
  getCurrentTopic(userId: string, workspaceRoot: string): Topic | null {
    const userTopics = Array.from(this.topics.values())
      .filter(t => t.userId === userId && t.workspaceRoot === workspaceRoot)
      .sort((a, b) => b.createdAt - a.createdAt);
    
    return userTopics.length > 0 ? userTopics[0] : null;
  }
  
  /**
   * 获取 Topic
   */
  getTopic(userId: string, topicId: string): Topic | null {
    const key = `${userId}:${topicId}`;
    return this.topics.get(key) || null;
  }
  
  /**
   * 添加消息到 Topic
   */
  addMessage(userId: string, topicId: string, role: 'user' | 'assistant', content: string): void {
    const topic = this.getTopic(userId, topicId);
    if (!topic) {
      throw new Error(`Topic ${topicId} not found`);
    }
    
    topic.messages.push({
      role,
      content,
      timestamp: Date.now()
    });
    topic.updatedAt = Date.now();
    
    logger.debug('context.topic', 'message.added', '消息已添加到 Topic', {
      topicId,
      userId,
      role,
      contentLength: content.length,
      messageCount: topic.messages.length
    });
  }
  
  /**
   * 提炼 Topic（使用 LLM）
   */
  async summarizeTopic(userId: string, topicId: string): Promise<TopicSummary> {
    const topic = this.getTopic(userId, topicId);
    if (!topic) {
      throw new Error(`Topic ${topicId} not found`);
    }
    
    if (topic.messages.length === 0) {
      throw new Error(`Topic ${topicId} has no messages to summarize`);
    }
    
    // 构建对话历史文本
    const conversationText = topic.messages.map(msg => {
      const role = msg.role === 'user' ? '用户' : 'AI';
      return `${role}: ${msg.content}`;
    }).join('\n\n');
    
    // 获取最后一条对话
    const lastUserMessage = topic.messages.filter(m => m.role === 'user').pop();
    const lastAssistantMessage = topic.messages.filter(m => m.role === 'assistant').pop();
    
    // 使用 LLM 提炼
    const prompt = `请分析以下对话，提炼出以下信息：

对话内容：
${conversationText}

请提炼并返回 JSON 格式：
{
  "coreQuestion": "核心问题或目标（1-2句话）",
  "completedActions": ["已完成的动作1", "已完成的动作2"],
  "unresolvedIssues": ["未解决的问题1", "未解决的问题2"]
}

只返回 JSON，不要其他文字。`;

    try {
      const response = await ollamaClient.chat({
        messages: [
          { role: 'system', content: '你是一个对话分析助手，负责提炼对话的核心信息。' },
          { role: 'user', content: prompt }
        ],
        stream: false,
        traceId: `topic-summary-${topicId}`
      });
      
      // 解析 JSON
      let summaryData: any;
      try {
        const jsonMatch = response.message.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          summaryData = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('No JSON found in response');
        }
      } catch (e) {
        // 如果解析失败，使用默认值
        logger.warn('context.topic', 'summary.parse.failed', 'Topic 提炼 JSON 解析失败，使用默认值', {
          topicId,
          response: response.message.substring(0, 200)
        });
        summaryData = {
          coreQuestion: lastUserMessage?.content || '未识别核心问题',
          completedActions: [],
          unresolvedIssues: []
        };
      }
      
      const summary: TopicSummary = {
        topicId,
        coreQuestion: summaryData.coreQuestion || lastUserMessage?.content || '未识别核心问题',
        completedActions: Array.isArray(summaryData.completedActions) ? summaryData.completedActions : [],
        unresolvedIssues: Array.isArray(summaryData.unresolvedIssues) ? summaryData.unresolvedIssues : [],
        lastMessage: lastUserMessage && lastAssistantMessage ? {
          user: lastUserMessage.content,
          assistant: lastAssistantMessage.content
        } : undefined,
        createdAt: topic.createdAt,
        updatedAt: Date.now()
      };
      
      topic.summary = summary;
      
      logger.info('context.topic', 'topic.summarized', 'Topic 提炼完成', {
        topicId,
        userId,
        coreQuestion: summary.coreQuestion.substring(0, 50),
        completedActionsCount: summary.completedActions.length,
        unresolvedIssuesCount: summary.unresolvedIssues.length
      });
      
      return summary;
    } catch (error: any) {
      logger.error('context.topic', 'topic.summarize.failed', 'Topic 提炼失败', {
        topicId,
        error: error.message
      });
      
      // 返回基础摘要
      const summary: TopicSummary = {
        topicId,
        coreQuestion: lastUserMessage?.content || '未识别核心问题',
        completedActions: [],
        unresolvedIssues: [],
        lastMessage: lastUserMessage && lastAssistantMessage ? {
          user: lastUserMessage.content,
          assistant: lastAssistantMessage.content
        } : undefined,
        createdAt: topic.createdAt,
        updatedAt: Date.now()
      };
      
      topic.summary = summary;
      return summary;
    }
  }
  
  /**
   * 切换 Topic（提炼当前 Topic，创建新 Topic）
   */
  async switchTopic(
    userId: string,
    workspaceRoot: string,
    newTopicInitialMessage?: string
  ): Promise<{ previousTopic: TopicSummary | null; newTopic: Topic }> {
    const currentTopic = this.getCurrentTopic(userId, workspaceRoot);
    let previousSummary: TopicSummary | null = null;
    
    // 提炼当前 Topic
    if (currentTopic && currentTopic.messages.length > 0) {
      try {
        previousSummary = await this.summarizeTopic(userId, currentTopic.topicId);
      } catch (error: any) {
        logger.warn('context.topic', 'topic.switch.summarize.failed', '切换 Topic 时提炼失败', {
          topicId: currentTopic.topicId,
          error: error.message
        });
      }
    }
    
    // 创建新 Topic
    const newTopic = this.createTopic(userId, workspaceRoot, newTopicInitialMessage);
    
    logger.info('context.topic', 'topic.switched', 'Topic 已切换', {
      previousTopicId: currentTopic?.topicId,
      newTopicId: newTopic.topicId,
      userId
    });
    
    return {
      previousTopic: previousSummary,
      newTopic
    };
  }
  
  /**
   * 获取 Topic 的对话历史（最近 N 轮）
   */
  getRecentMessages(topic: Topic, count: number): Array<{ role: 'user' | 'assistant'; content: string }> {
    const messages = topic.messages.slice(-count * 2); // 每轮包含 user + assistant
    return messages.map(m => ({
      role: m.role,
      content: m.content
    }));
  }
}

/**
 * 全局 Topic 管理器实例
 */
export const topicManager = new TopicManager();

