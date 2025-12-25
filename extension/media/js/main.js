import { createChatController } from './controllers/chatController.js';
import { createVscodeService } from './services/vscodeService.js';

const vscodeService = createVscodeService();
const chatController = createChatController(vscodeService);

document.addEventListener('DOMContentLoaded', () => {
  chatController.init();
});

vscodeService.onMessage((message) => {
  if (chatController.handleMessage(message)) {
    return;
  }
});

