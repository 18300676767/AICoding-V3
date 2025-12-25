// 事件处理控制器
import { updateFileCardState } from '../services/fileCardManager.js';
import { getVscodeApi } from '../utils/vscodeApi.js';

const vscode = getVscodeApi();

/**
 * 创建事件处理器
 */
export function createEventHandler(historyRenderer) {
  /**
   * 处理窗口消息事件
   */
  function handleMessage(event) {
    const msg = event.data;
    // 支持两种消息格式：type 和 command
    const messageType = msg?.type || msg?.command;
    if (!messageType) return;
    
    switch (messageType) {
      case 'STREAM_CHAT_HISTORY':
        // 【根因定位】记录接收到的消息
        const history1 = msg.history || msg.body?.history || [];
        
        // 【业务修复】确保所有历史记录项的 markdownText 都是字符串
        const sanitizedHistory1 = history1.map((item, idx) => {
          const sanitized = { ...item };
          const originalMarkdownText = item.markdownText;
          const originalType = typeof originalMarkdownText;
          
          // 【业务修复】检查是否是对象类型
          if (sanitized.markdownText && typeof sanitized.markdownText !== 'string') {
            console.warn(`[EventHandler] 【业务修复】发现非字符串 markdownText，开始转换`, {
              index: idx,
              itemId: sanitized.id,
              entity: sanitized.entity,
              markdownTextType: typeof sanitized.markdownText,
              markdownTextValue: sanitized.markdownText
            });
            
            // 如果是对象，尝试提取内容或转换为 JSON
            if (typeof sanitized.markdownText === 'object' && sanitized.markdownText !== null) {
              const obj = sanitized.markdownText;
              if ('content' in obj && typeof obj.content === 'string') {
                sanitized.markdownText = obj.content;
              } else if ('text' in obj && typeof obj.text === 'string') {
                sanitized.markdownText = obj.text;
              } else if ('message' in obj && typeof obj.message === 'string') {
                sanitized.markdownText = obj.message;
              } else {
                sanitized.markdownText = JSON.stringify(sanitized.markdownText, null, 2);
              }
            } else {
              sanitized.markdownText = String(sanitized.markdownText || '');
            }
            
            // 最终确保是字符串
            if (typeof sanitized.markdownText !== 'string') {
              sanitized.markdownText = String(sanitized.markdownText || '');
            }
          } 
          // 【业务修复】检查字符串是否包含 [object Object]（说明原始数据是对象但被错误转换为字符串）
          else if (typeof sanitized.markdownText === 'string' && sanitized.markdownText.includes('[object Object]')) {
            console.error(`[EventHandler] ⚠️【业务修复】发现包含 [object Object] 的字符串！原始数据可能被错误转换`, {
              index: idx,
              itemId: sanitized.id,
              entity: sanitized.entity,
              markdownTextLength: sanitized.markdownText.length,
              markdownTextPreview: sanitized.markdownText.substring(0, 200),
              originalType: originalType,
              originalValue: originalMarkdownText,
              // 尝试从原始消息中恢复
              originalItem: item
            });
            
            // 【业务修复】尝试从原始 item 中恢复正确的 markdownText
            // 如果原始数据是对象，尝试提取
            if (originalType === 'object' && originalMarkdownText !== null) {
              const obj = originalMarkdownText;
              if ('content' in obj && typeof obj.content === 'string') {
                sanitized.markdownText = obj.content;
                console.log(`[EventHandler] 【业务修复】从原始对象中提取 content 字段`, {
                  extractedLength: obj.content.length,
                  extractedPreview: obj.content.substring(0, 100)
                });
              } else if ('text' in obj && typeof obj.text === 'string') {
                sanitized.markdownText = obj.text;
                console.log(`[EventHandler] 【业务修复】从原始对象中提取 text 字段`, {
                  extractedLength: obj.text.length,
                  extractedPreview: obj.text.substring(0, 100)
                });
              } else if ('message' in obj && typeof obj.message === 'string') {
                sanitized.markdownText = obj.message;
                console.log(`[EventHandler] 【业务修复】从原始对象中提取 message 字段`, {
                  extractedLength: obj.message.length,
                  extractedPreview: obj.message.substring(0, 100)
                });
              } else {
                // 无法恢复，清空内容
                console.error(`[EventHandler] ⚠️【业务修复】无法从原始对象中提取文本字段，清空 markdownText`);
                sanitized.markdownText = '';
              }
            } else {
              // 原始数据不是对象，说明问题在更早的阶段，清空内容
              console.error(`[EventHandler] ⚠️【业务修复】原始数据不是对象，无法恢复，清空 markdownText`, {
                index: idx,
                itemId: sanitized.id,
                entity: sanitized.entity,
                originalType: originalType,
                originalValue: originalMarkdownText,
                originalValuePreview: typeof originalMarkdownText === 'string' 
                  ? originalMarkdownText.substring(0, 200) 
                  : String(originalMarkdownText).substring(0, 200),
                originalValueLength: typeof originalMarkdownText === 'string' ? originalMarkdownText.length : 0,
                // 【业务修复】检查原始 item 的完整结构
                originalItemKeys: Object.keys(item || {}),
                originalItemMarkdownText: item?.markdownText,
                originalItemMarkdownTextType: typeof item?.markdownText,
                originalItemMarkdownTextPreview: typeof item?.markdownText === 'string' 
                  ? item.markdownText.substring(0, 200) 
                  : String(item?.markdownText || '').substring(0, 200),
                // 【业务修复】检查是否有其他字段可能包含正确的内容
                originalItemHasContent: 'content' in (item || {}),
                originalItemHasText: 'text' in (item || {}),
                originalItemHasMessage: 'message' in (item || {}),
                originalItemFull: item
              });
              sanitized.markdownText = '';
            }
          } 
          else if (!sanitized.markdownText) {
            sanitized.markdownText = '';
          }
          return sanitized;
        });
        
        console.log('[EventHandler] 【根因定位】收到 STREAM_CHAT_HISTORY 消息', {
          historyLength: sanitizedHistory1.length,
          hasHistory: Array.isArray(sanitizedHistory1) && sanitizedHistory1.length > 0,
          lastItem: sanitizedHistory1.length > 0 ? {
            id: sanitizedHistory1[sanitizedHistory1.length - 1]?.id,
            entity: sanitizedHistory1[sanitizedHistory1.length - 1]?.entity,
            markdownTextType: typeof sanitizedHistory1[sanitizedHistory1.length - 1]?.markdownText,
            markdownTextLength: typeof sanitizedHistory1[sanitizedHistory1.length - 1]?.markdownText === 'string' 
              ? sanitizedHistory1[sanitizedHistory1.length - 1].markdownText.length 
              : 0,
            markdownTextPreview: typeof sanitizedHistory1[sanitizedHistory1.length - 1]?.markdownText === 'string'
              ? sanitizedHistory1[sanitizedHistory1.length - 1].markdownText.substring(0, 100)
              : String(sanitizedHistory1[sanitizedHistory1.length - 1]?.markdownText || '').substring(0, 100)
          } : null
        });
        
        // 流式输出中，立即渲染，不使用防抖（确保实时显示）
        historyRenderer.clearCache();
        historyRenderer.renderHistoryInternal(sanitizedHistory1);
        break;
      case 'STREAM_CHAT_HISTORY_ENDED':
      case 'GET_CHAT_HISTORY_COMPLETE':
        // 【根因定位】记录接收到的消息
        const history2 = msg.history || msg.body?.history || [];
        
        // 【业务修复】确保所有历史记录项的 markdownText 都是字符串
        const sanitizedHistory2 = history2.map((item, idx) => {
          const sanitized = { ...item };
          const originalMarkdownText = item.markdownText;
          const originalType = typeof originalMarkdownText;
          
          // 【业务修复】检查是否是对象类型
          if (sanitized.markdownText && typeof sanitized.markdownText !== 'string') {
            console.warn(`[EventHandler] 【业务修复】发现非字符串 markdownText，开始转换`, {
              index: idx,
              itemId: sanitized.id,
              entity: sanitized.entity,
              markdownTextType: typeof sanitized.markdownText,
              markdownTextValue: sanitized.markdownText
            });
            
            // 如果是对象，尝试提取内容或转换为 JSON
            if (typeof sanitized.markdownText === 'object' && sanitized.markdownText !== null) {
              const obj = sanitized.markdownText;
              if ('content' in obj && typeof obj.content === 'string') {
                sanitized.markdownText = obj.content;
              } else if ('text' in obj && typeof obj.text === 'string') {
                sanitized.markdownText = obj.text;
              } else if ('message' in obj && typeof obj.message === 'string') {
                sanitized.markdownText = obj.message;
              } else {
                sanitized.markdownText = JSON.stringify(sanitized.markdownText, null, 2);
              }
            } else {
              sanitized.markdownText = String(sanitized.markdownText || '');
            }
            
            // 最终确保是字符串
            if (typeof sanitized.markdownText !== 'string') {
              sanitized.markdownText = String(sanitized.markdownText || '');
            }
          } 
          // 【业务修复】检查字符串是否包含 [object Object]（说明原始数据是对象但被错误转换为字符串）
          else if (typeof sanitized.markdownText === 'string' && sanitized.markdownText.includes('[object Object]')) {
            console.error(`[EventHandler] ⚠️【业务修复】发现包含 [object Object] 的字符串！原始数据可能被错误转换`, {
              index: idx,
              itemId: sanitized.id,
              entity: sanitized.entity,
              markdownTextLength: sanitized.markdownText.length,
              markdownTextPreview: sanitized.markdownText.substring(0, 200),
              originalType: originalType,
              originalValue: originalMarkdownText,
              // 尝试从原始消息中恢复
              originalItem: item
            });
            
            // 【业务修复】尝试从原始 item 中恢复正确的 markdownText
            // 如果原始数据是对象，尝试提取
            if (originalType === 'object' && originalMarkdownText !== null) {
              const obj = originalMarkdownText;
              if ('content' in obj && typeof obj.content === 'string') {
                sanitized.markdownText = obj.content;
                console.log(`[EventHandler] 【业务修复】从原始对象中提取 content 字段`, {
                  extractedLength: obj.content.length,
                  extractedPreview: obj.content.substring(0, 100)
                });
              } else if ('text' in obj && typeof obj.text === 'string') {
                sanitized.markdownText = obj.text;
                console.log(`[EventHandler] 【业务修复】从原始对象中提取 text 字段`, {
                  extractedLength: obj.text.length,
                  extractedPreview: obj.text.substring(0, 100)
                });
              } else if ('message' in obj && typeof obj.message === 'string') {
                sanitized.markdownText = obj.message;
                console.log(`[EventHandler] 【业务修复】从原始对象中提取 message 字段`, {
                  extractedLength: obj.message.length,
                  extractedPreview: obj.message.substring(0, 100)
                });
              } else {
                // 无法恢复，清空内容
                console.error(`[EventHandler] ⚠️【业务修复】无法从原始对象中提取文本字段，清空 markdownText`);
                sanitized.markdownText = '';
              }
            } else {
              // 原始数据不是对象，说明问题在更早的阶段，清空内容
              console.error(`[EventHandler] ⚠️【业务修复】原始数据不是对象，无法恢复，清空 markdownText`);
              sanitized.markdownText = '';
            }
          } 
          else if (!sanitized.markdownText) {
            sanitized.markdownText = '';
          }
          return sanitized;
        });
        
        console.log(`[EventHandler] 【根因定位】收到 ${messageType} 消息`, {
          historyLength: sanitizedHistory2.length,
          hasHistory: Array.isArray(sanitizedHistory2) && sanitizedHistory2.length > 0,
          lastItem: sanitizedHistory2.length > 0 ? {
            id: sanitizedHistory2[sanitizedHistory2.length - 1]?.id,
            entity: sanitizedHistory2[sanitizedHistory2.length - 1]?.entity,
            markdownTextType: typeof sanitizedHistory2[sanitizedHistory2.length - 1]?.markdownText,
            markdownTextLength: typeof sanitizedHistory2[sanitizedHistory2.length - 1]?.markdownText === 'string' 
              ? sanitizedHistory2[sanitizedHistory2.length - 1].markdownText.length 
              : 0,
            markdownTextPreview: typeof sanitizedHistory2[sanitizedHistory2.length - 1]?.markdownText === 'string'
              ? sanitizedHistory2[sanitizedHistory2.length - 1].markdownText.substring(0, 100)
              : String(sanitizedHistory2[sanitizedHistory2.length - 1]?.markdownText || '').substring(0, 100)
          } : null
        });
        
        // 流式输出结束，强制更新一次
        historyRenderer.clearCache();
        historyRenderer.renderHistoryInternal(sanitizedHistory2);
        break;
      case 'WORKSPACE_CHANGE_APPLIED':
        // 更新对应文件卡片的状态
        if (msg.files && Array.isArray(msg.files)) {
          msg.files.forEach(filePath => {
            updateFileCardState(filePath, msg.success ? 'accepted' : 'pending', msg.chatSectionId);
          });
        }
        appendBubble(
          msg.success ? '已应用更改' : `应用更改失败：${msg.errorMessage ?? ''}`,
          'ASSISTANT'
        );
        break;
      case 'WORKSPACE_CHANGE_REJECTED':
        // 更新对应文件卡片的状态
        if (msg.files && Array.isArray(msg.files)) {
          msg.files.forEach(filePath => {
            updateFileCardState(filePath, 'rejected', msg.chatSectionId);
          });
        }
        break;
      case 'actionCompleted':
        // 处理操作完成消息（包括命令执行结果）
        if (msg.action === 'run_command') {
          if (msg.success) {
            appendBubble(`✅ 命令执行成功\n${msg.message || ''}`, 'ASSISTANT');
          } else {
            appendBubble(`❌ 命令执行失败\n${msg.message || '未知错误'}`, 'ASSISTANT');
          }
        }
        break;
      default:
        break;
    }
  }

  /**
   * 简单的气泡追加函数（用于系统消息）
   */
  function appendBubble(text, role = 'ASSISTANT') {
    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${role === 'USER' ? 'user' : 'assistant'}`;
    bubble.textContent = text;
    const historyEl = document.querySelector('.chat-history');
    if (historyEl) {
      historyEl.append(bubble);
    }
  }

  return {
    handleMessage
  };
}

