"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.useAutoScroll = useAutoScroll;
const react_1 = require("react");
function useAutoScroll({ messagesContainerRef, messagesEndRef, shouldScroll, dependencies, }) {
    (0, react_1.useEffect)(() => {
        if (!shouldScroll)
            return;
        const container = messagesContainerRef.current;
        const endElement = messagesEndRef.current;
        if (!container || !endElement)
            return;
        // 使用 requestAnimationFrame 确保 DOM 更新后再滚动
        requestAnimationFrame(() => {
            endElement.scrollIntoView({ behavior: 'smooth', block: 'end' });
        });
    }, dependencies);
}
//# sourceMappingURL=useAutoScroll.js.map