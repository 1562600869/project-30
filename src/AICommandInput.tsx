import {
  useState,
  useRef,
  useCallback,
  useEffect,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';
import { useCommands } from './useCommands';
import type { AICommand, CommandPanelPosition } from './types';
import './AICommandInput.css';

interface AICommandInputProps {
  placeholder?: string;
  onSubmit?: (text: string) => void;
}

export default function AICommandInput({
  placeholder = '输入内容，键入 / 触发AI指令...',
  onSubmit,
}: AICommandInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [value, setValue] = useState('');
  const [showPanel, setShowPanel] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [slashPos, setSlashPos] = useState<number | null>(null);
  const [panelPosition, setPanelPosition] = useState<CommandPanelPosition>({ top: 0, left: 0 });

  const { commands, loading, error } = useCommands();

  // 从 slashPos 后截取搜索关键词，过滤命令
  const query =
    slashPos !== null ? value.slice(slashPos + 1, textareaRef.current?.selectionStart ?? value.length) : '';

  const filtered = commands.filter(
    (cmd) => cmd.name.includes(query) || cmd.id.includes(query.toLowerCase()),
  );

  // ---- 光标坐标计算 ----
  const computeCursorPosition = useCallback(() => {
    const textarea = textareaRef.current;
    const mirror = mirrorRef.current;
    if (!textarea || !mirror) return;

    const style = window.getComputedStyle(textarea);
    const properties = [
      'fontFamily', 'fontSize', 'fontWeight', 'lineHeight',
      'paddingTop', 'paddingLeft', 'paddingRight', 'borderWidth',
      'boxSizing', 'wordWrap', 'whiteSpace', 'overflowWrap',
    ] as const;

    properties.forEach((prop) => {
      mirror.style[prop as 'fontFamily'] = style.getPropertyValue(
        prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`),
      );
    });
    mirror.style.width = `${textarea.clientWidth}px`;
    mirror.style.whiteSpace = 'pre-wrap';
    mirror.style.wordWrap = 'break-word';

    const cursorIndex = textarea.selectionStart;
    const textBefore = value.slice(0, cursorIndex);

    mirror.textContent = textBefore;
    const span = document.createElement('span');
    span.textContent = value.slice(cursorIndex) || '\u200b';
    mirror.appendChild(span);

    const textareaRect = textarea.getBoundingClientRect();
    const spanRect = span.getBoundingClientRect();
    const mirrorRect = mirror.getBoundingClientRect();

    setPanelPosition({
      top: spanRect.top - mirrorRect.top + parseInt(style.paddingTop) + parseInt(style.lineHeight || style.fontSize),
      left: spanRect.left - mirrorRect.left + parseInt(style.paddingLeft),
    });

    // 也保证面板不溢出容器右侧
    const containerRect = textarea.parentElement?.getBoundingClientRect();
    if (containerRect) {
      const panelWidth = 280;
      const maxLeft = containerRect.width - panelWidth - 8;
      if (panelPosition.left > maxLeft) {
        setPanelPosition((prev) => ({ ...prev, left: Math.max(0, maxLeft) }));
      }
    }

    void textareaRect; // used for reference
  }, [value, panelPosition.left]);

  // ---- 输入变化 ----
  const handleChange = useCallback(
    (e: ChangeEvent<HTMLTextAreaElement>) => {
      const newValue = e.target.value;
      const cursor = e.target.selectionStart;
      setValue(newValue);

      // 检测是否刚输入了 /
      const charBefore = newValue[cursor - 1];
      if (charBefore === '/') {
        // 确保 / 前面是空白或在行首
        const charBeforeSlash = cursor >= 2 ? newValue[cursor - 2] : undefined;
        if (charBeforeSlash === undefined || charBeforeSlash === ' ' || charBeforeSlash === '\n') {
          setSlashPos(cursor - 1);
          setShowPanel(true);
          setSelectedIndex(0);
          requestAnimationFrame(computeCursorPosition);
          return;
        }
      }

      // 如果面板已打开，检查 slash 是否仍有效
      if (showPanel && slashPos !== null) {
        if (cursor <= slashPos || newValue[slashPos] !== '/') {
          setShowPanel(false);
          setSlashPos(null);
        } else {
          setSelectedIndex(0);
          requestAnimationFrame(computeCursorPosition);
        }
      }
    },
    [showPanel, slashPos, computeCursorPosition],
  );

  // ---- 选择命令 ----
  const selectCommand = useCallback(
    (cmd: AICommand) => {
      if (slashPos === null) return;
      const textarea = textareaRef.current;
      if (!textarea) return;

      const before = value.slice(0, slashPos);
      const after = value.slice(textarea.selectionStart);
      const insertion = `/${cmd.name} `;
      const newValue = before + insertion + after;

      setValue(newValue);
      setShowPanel(false);
      setSlashPos(null);

      // 恢复焦点并设置光标位置
      requestAnimationFrame(() => {
        textarea.focus();
        const newCursor = before.length + insertion.length;
        textarea.setSelectionRange(newCursor, newCursor);
      });
    },
    [slashPos, value],
  );

  // ---- 键盘导航 ----
  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (!showPanel) {
        if (e.key === 'Enter' && !e.shiftKey && onSubmit) {
          e.preventDefault();
          onSubmit(value);
          setValue('');
        }
        return;
      }

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) => (prev + 1) % Math.max(filtered.length, 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) => (prev - 1 + filtered.length) % Math.max(filtered.length, 1));
          break;
        case 'Enter':
        case 'Tab':
          e.preventDefault();
          if (filtered.length > 0) {
            selectCommand(filtered[selectedIndex]);
          }
          break;
        case 'Escape':
          e.preventDefault();
          setShowPanel(false);
          setSlashPos(null);
          break;
      }
    },
    [showPanel, filtered, selectedIndex, selectCommand, onSubmit, value],
  );

  // 点击外部关闭面板
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        textareaRef.current &&
        !textareaRef.current.contains(e.target as Node)
      ) {
        setShowPanel(false);
        setSlashPos(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 确保选中项在可见范围内
  useEffect(() => {
    if (!showPanel || !panelRef.current) return;
    const selected = panelRef.current.querySelector('.command-item.selected');
    selected?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, showPanel]);

  return (
    <div className="ai-command-input-wrapper">
      <textarea
        ref={textareaRef}
        className="ai-command-textarea"
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={4}
      />

      {/* 用于计算光标位置的隐藏镜像 */}
      <div ref={mirrorRef} className="ai-command-mirror" aria-hidden="true" />

      {showPanel && (
        <div
          ref={panelRef}
          className="command-panel"
          style={{ top: panelPosition.top, left: panelPosition.left }}
          role="listbox"
          aria-label="AI 指令列表"
        >
          {loading && (
            <div className="command-panel-status">
              <span className="spinner" />
              加载指令中...
            </div>
          )}

          {error && (
            <div className="command-panel-status command-panel-error">
              加载失败: {error}
            </div>
          )}

          {!loading && !error && filtered.length === 0 && (
            <div className="command-panel-status command-panel-empty">
              没有匹配的指令
            </div>
          )}

          {!loading &&
            !error &&
            filtered.map((cmd, index) => (
              <div
                key={cmd.id}
                className={`command-item ${index === selectedIndex ? 'selected' : ''}`}
                role="option"
                aria-selected={index === selectedIndex}
                onMouseEnter={() => setSelectedIndex(index)}
                onMouseDown={(e) => {
                  e.preventDefault(); // 防止 textarea 失焦
                  selectCommand(cmd);
                }}
              >
                <span className="command-icon">{cmd.icon}</span>
                <div className="command-info">
                  <span className="command-name">/{cmd.name}</span>
                  <span className="command-desc">{cmd.description}</span>
                </div>
              </div>
            ))}

          <div className="command-panel-footer">
            <span><kbd>↑↓</kbd> 导航</span>
            <span><kbd>Enter</kbd> 选择</span>
            <span><kbd>Esc</kbd> 关闭</span>
          </div>
        </div>
      )}
    </div>
  );
}
