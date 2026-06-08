import { useState, useEffect } from 'react';
import type { AICommand } from '../types';

/**
 * Default preset AI commands.
 */
const PRESET_COMMANDS: AICommand[] = [
  { id: 'translate', name: '翻译', description: '将文本翻译为目标语言', icon: '🌐' },
  { id: 'summarize', name: '总结', description: '提取文本的核心要点', icon: '📝' },
  { id: 'polish', name: '润色', description: '优化文本表达，使其更流畅', icon: '✨' },
  { id: 'explain', name: '解释', description: '详细解释文本的含义', icon: '💡' },
  { id: 'rewrite', name: '重写', description: '用不同的方式重新表述文本', icon: '🔄' },
  { id: 'expand', name: '扩写', description: '扩展文本内容，增加细节', icon: '📖' },
  { id: 'correct', name: '纠错', description: '检查并修正文本中的错误', icon: '🔍' },
  { id: 'formalize', name: '正式化', description: '将文本转换为正式语气', icon: '👔' },
  { id: 'casualize', name: '口语化', description: '将文本转换为口语化表达', icon: '💬' },
  { id: 'code-review', name: '代码审查', description: '审查代码质量并提出建议', icon: '🛠️' },
];

/**
 * Custom hook to load AI commands asynchronously.
 *
 * Simulates an async API call with a 600ms delay.
 * Returns the commands list along with loading and error states.
 *
 * @returns {{ commands: AICommand[], loading: boolean, error: string | null }}
 */
export function useCommands() {
  const [commands, setCommands] = useState<AICommand[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchCommands() {
      setLoading(true);
      setError(null);

      try {
        // Simulate async API call
        await new Promise((resolve) => setTimeout(resolve, 600));

        if (!cancelled) {
          setCommands(PRESET_COMMANDS);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '加载命令失败');
          setLoading(false);
        }
      }
    }

    fetchCommands();

    return () => {
      cancelled = true;
    };
  }, []);

  return { commands, loading, error };
}
