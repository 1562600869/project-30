import { useState } from 'react';
import AICommandInput from './AICommandInput';

export default function App() {
  const [messages, setMessages] = useState<string[]>([]);

  const handleSubmit = (text: string) => {
    if (text.trim()) {
      setMessages((prev) => [...prev, text]);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f7f8fa', padding: '40px 20px' }}>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8, color: '#1a1a1a' }}>
          AI Command Input
        </h1>
        <p style={{ fontSize: 14, color: '#6b7280', marginBottom: 24 }}>
          输入 <code style={{ background: '#f0f0ff', padding: '2px 6px', borderRadius: 4 }}>/</code> 触发AI指令面板，使用方向键导航，Enter选择。
        </p>

        <AICommandInput onSubmit={handleSubmit} />

        {messages.length > 0 && (
          <div style={{ marginTop: 32 }}>
            <h3 style={{ fontSize: 14, fontWeight: 600, color: '#6b7280', marginBottom: 12 }}>
              已发送的消息
            </h3>
            {messages.map((msg, i) => (
              <div
                key={i}
                style={{
                  padding: '10px 14px',
                  background: '#fff',
                  border: '1px solid #e5e7eb',
                  borderRadius: 8,
                  marginBottom: 8,
                  fontSize: 14,
                  color: '#1a1a1a',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {msg}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
