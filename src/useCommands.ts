import { useState, useEffect } from 'react';
import type { AICommand } from './types';

const DEFAULT_COMMANDS: AICommand[] = [
  { id: 'translate', name: '翻译', description: '将文本翻译为其他语言', icon: '🌐' },
  { id: 'summarize', name: '总结', description: '生成文本的简洁摘要', icon: '📝' },
  { id: 'polish', name: '润色', description: '优化文本表达和措辞', icon: '✨' },
  { id: 'explain', name: '解释', description: '详细解释文本含义', icon: '💡' },
  { id: 'rewrite', name: '重写', description: '用不同方式重新表述', icon: '🔄' },
  { id: 'expand', name: '扩写', description: '扩展文本内容和细节', icon: '📖' },
  { id: 'correct', name: '纠错', description: '修正语法和拼写错误', icon: '🔍' },
  { id: 'tone-formal', name: '正式化', description: '转换为正式的语气', icon: '👔' },
  { id: 'tone-casual', name: '口语化', description: '转换为轻松的口语风格', icon: '💬' },
  { id: 'code-review', name: '代码审查', description: '审查代码并给出建议', icon: '🧑‍💻' },
];

async function fetchCommands(): Promise<AICommand[]> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(DEFAULT_COMMANDS), 600);
  });
}

export function useCommands() {
  const [commands, setCommands] = useState<AICommand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError(null);

    fetchCommands()
      .then((data) => {
        if (!cancelled) {
          setCommands(data);
          setLoading(false);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { commands, loading, error };
}
