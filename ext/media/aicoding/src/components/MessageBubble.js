"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const react_1 = __importDefault(require("react"));
const StreamingMessage_1 = __importDefault(require("./StreamingMessage"));
require("../styles/MessageBubble.css");
const MessageBubble = ({ message }) => {
    const isUser = message.role === 'user';
    return (<div className={`message-bubble ${isUser ? 'message-bubble-user' : 'message-bubble-assistant'}`}>
      <div className="message-content">
        {isUser ? (<div className="message-text">{message.content}</div>) : (<StreamingMessage_1.default content={message.content} complete={message.complete}/>)}
      </div>
    </div>);
};
exports.default = MessageBubble;
//# sourceMappingURL=MessageBubble.js.map