"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const react_1 = __importDefault(require("react"));
const ChatInterface_1 = __importDefault(require("./components/ChatInterface"));
require("./styles/App.css");
const App = () => {
    return (<div className="app">
      <ChatInterface_1.default />
    </div>);
};
exports.default = App;
//# sourceMappingURL=App.js.map