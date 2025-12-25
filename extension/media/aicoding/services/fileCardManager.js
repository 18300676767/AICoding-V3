// 文件卡片管理服务
import { updateFileActionState } from '../view/diffCardView.js';

/**
 * 根据文件路径更新文件卡片状态
 */
export function updateFileCardState(filePath, actionState, chatSectionId) {
  // 查找对应的文件卡片
  const sections = document.querySelectorAll('.workspace-change-file');
  sections.forEach(section => {
    const sectionFilePath = section.getAttribute('data-file-path');
    const sectionChatId = section.getAttribute('data-chat-section-id');
    const currentState = section.getAttribute('data-action-state');
    
    // 如果已经处于最终状态（accepted 或 rejected），不再更新
    if (currentState === 'accepted' || currentState === 'rejected') {
      return;
    }
    
    // 匹配文件路径和聊天会话ID
    if (sectionFilePath === filePath && (!chatSectionId || sectionChatId === chatSectionId)) {
      updateFileActionState(section, actionState);
    }
  });
}

