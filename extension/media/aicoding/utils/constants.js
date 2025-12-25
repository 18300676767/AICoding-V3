// 常量定义
export const CODE_PREVIEW_LINE_COUNT = 10;

export const ICON_SVGS = {
  accept:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 11.5L3 8l1.4-1.4 2.1 2.1 5.1-5.1L13 5.1z" fill="currentColor"/></svg>',
  reject:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.2 4.2L5.6 2.8 8 5.2l2.4-2.4 1.4 1.4L9.4 6.6l2.4 2.4-1.4 1.4L8 8l-2.4 2.4-1.4-1.4L6.6 6.6z" fill="currentColor"/></svg>',
  copy:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2h7v9h-2v3H4V5h2zm4 9H6V4h4zM3 6H1v9h7v-2H3z" fill="currentColor"/></svg>',
  run:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0L6 4L2 2L2 6L0 8L2 10L2 14L6 12L8 16L10 12L14 14L14 10L16 8L14 6L14 2L10 4L8 0Z" fill="currentColor"/><path d="M6 5L11 8L6 11V5Z" fill="currentColor"/></svg>'
};

/**
 * 判断是否为可执行的脚本语言
 */
export function isExecutableLanguage(language) {
  const lang = (language || '').toLowerCase();
  return ['sh', 'shell', 'bash', 'zsh', 'fish', 'powershell', 'ps1', 'ps', 'cmd', 'bat'].includes(lang);
}

