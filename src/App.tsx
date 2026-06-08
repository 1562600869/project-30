import React, { useState } from 'react';
import AICommandInput from './components/AICommandInput';
import './App.css';

interface Message {
  id: string;
  text: string;
  timestamp: Date;
}

const App: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);

  const handleSubmit = (text: string) => {
    if (!text.trim()) return;
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), text, timestamp: new Date() },
    ]);
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>🤖 AI Command Input</h1>
        <p className="app-subtitle">
          输入 <code>/</code> 触发 AI 指令面板，快速选择预设命令
        </p>
      </header>

      <div className="app-messages">
        {messages.length === 0 ? (
          <div className="app-empty">
            <span>💡</span>
            <p>试试在输入框中输入 <code>/翻译</code> 或 <code>/总结</code></p>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="app-message">
              <span className="app-message-text">{msg.text}</span>
              <span className="app-message-time">
                {msg.timestamp.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="app-input-area">
        <AICommandInput
          onSubmit={handleSubmit}
          placeholder="输入 / 触发 AI 指令，或直接输入内容后按 Enter 提交..."
        />
      </div>
    </div>
  );
};

export default App;
