import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  useMemo,
} from 'react';
import type { AICommand, CommandPanelPosition, SlashState } from '../types';
import { useCommands } from '../hooks/useCommands';
import './AICommandInput.css';

interface AICommandInputProps {
  /** Called when the user submits text (presses Enter without selecting a command) */
  onSubmit?: (text: string) => void;
  /** Placeholder text */
  placeholder?: string;
  /** Optional external commands override (if not provided, uses useCommands hook) */
  externalCommands?: AICommand[];
}

/**
 * AICommandInput - A textarea component with slash-command palette support.
 *
 * Features:
 * - Type '/' to trigger the command palette
 * - Filter commands by typing after '/'
 * - Navigate with ArrowUp/Down, select with Enter/Tab, dismiss with Escape
 * - Async loading of commands with loading/error states
 * - Handles empty command lists gracefully
 * - Positions command panel near the cursor using a mirror div technique
 */
export const AICommandInput: React.FC<AICommandInputProps> = ({
  onSubmit,
  placeholder = '输入 / 触发 AI 指令...',
  externalCommands,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const { commands: hookCommands, loading, error } = useCommands();
  const commands = externalCommands ?? hookCommands;

  const [value, setValue] = useState('');
  const [slashState, setSlashState] = useState<SlashState>({
    isOpen: false,
    slashIndex: -1,
    filter: '',
  });
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [panelPosition, setPanelPosition] = useState<CommandPanelPosition>({ top: 0, left: 0 });

  // Filter commands based on the text typed after '/'
  const filteredCommands = useMemo(() => {
    if (!slashState.isOpen) return [];
    const filter = slashState.filter.toLowerCase();
    if (!filter) return commands;
    return commands.filter(
      (cmd) =>
        cmd.name.toLowerCase().includes(filter) ||
        cmd.id.toLowerCase().includes(filter) ||
        cmd.description.toLowerCase().includes(filter)
    );
  }, [commands, slashState]);

  // Reset selected index when filtered list changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [filteredCommands.length, slashState.isOpen]);

  /**
   * Calculate the cursor position in the textarea using a mirror div technique.
   * Creates a hidden div that mirrors the textarea content up to the cursor,
   * then reads the span position to determine pixel coordinates.
   */
  const updatePanelPosition = useCallback(() => {
    const textarea = textareaRef.current;
    const mirror = mirrorRef.current;
    if (!textarea || !mirror) return;

    const { selectionStart } = textarea;
    if (selectionStart === null) return;

    // Get textarea styles for mirroring
    const computedStyle = window.getComputedStyle(textarea);
    const propertiesToCopy = [
      'fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight',
      'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
      'wordSpacing', 'wordWrap', 'whiteSpace', 'textTransform', 'textIndent',
      'boxSizing', 'width', 'wordBreak',
    ] as const;

    propertiesToCopy.forEach((prop) => {
      mirror.style[prop] = computedStyle[prop];
    });

    // Mirror content up to cursor, with a marker span at cursor position
    const textBeforeCursor = textarea.value.substring(0, selectionStart);
    mirror.innerHTML = '';

    const textNode = document.createTextNode(textBeforeCursor);
    const marker = document.createElement('span');
    marker.textContent = '|';
    marker.className = 'cursor-marker';

    mirror.appendChild(textNode);
    mirror.appendChild(marker);

    // Get marker position relative to mirror
    const markerRect = marker.getBoundingClientRect();
    const mirrorRect = mirror.getBoundingClientRect();

    const left = markerRect.left - mirrorRect.left;
    const top = markerRect.top - mirrorRect.top + parseInt(computedStyle.lineHeight) + 4;

    setPanelPosition({ top, left: Math.min(left, textarea.offsetWidth - 280) });
  }, []);

  /**
   * Detect if a slash command should be triggered.
   * Returns the slash index and current filter text, or null if not applicable.
   */
  const detectSlash = useCallback((text: string, cursorPos: number): SlashState => {
    // Look backwards from cursor for a '/' that starts a command
    for (let i = cursorPos - 1; i >= 0; i--) {
      const char = text[i];

      // If we hit whitespace or newline before finding '/', no command
      if (char === '\n') break;

      if (char === '/') {
        // Slash must be at start of input or preceded by whitespace
        if (i === 0 || /\s/.test(text[i - 1])) {
          const filter = text.substring(i + 1, cursorPos);
          return { isOpen: true, slashIndex: i, filter };
        }
        break;
      }
    }

    return { isOpen: false, slashIndex: -1, filter: '' };
  }, []);

  /**
   * Handle input changes - detect slash commands and update state.
   */
  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    const cursorPos = e.target.selectionStart ?? newValue.length;

    setValue(newValue);

    const newSlashState = detectSlash(newValue, cursorPos);
    setSlashState(newSlashState);

    if (newSlashState.isOpen) {
      updatePanelPosition();
    }

    // Auto-resize textarea
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [detectSlash, updatePanelPosition]);

  /**
   * Apply a selected command: replace the slash-query with '/命令名 '.
   */
  const applyCommand = useCallback((command: AICommand) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const { slashIndex } = slashState;
    const cursorPos = textarea.selectionStart ?? value.length;

    // Build new value: everything before slash + /命令名 + space + everything after cursor
    const before = value.substring(0, slashIndex);
    const after = value.substring(cursorPos);
    const insertion = `/${command.name} `;
    const newValue = before + insertion + after;

    setValue(newValue);
    setSlashState({ isOpen: false, slashIndex: -1, filter: '' });

    // Set cursor position after the inserted command
    const newCursorPos = insertion.length + before.length;
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(newCursorPos, newCursorPos);

      // Auto-resize
      textarea.style.height = 'auto';
      textarea.style.height = `${textarea.scrollHeight}px`;
    });
  }, [slashState, value]);

  /**
   * Handle keyboard events for navigation and selection.
   */
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!slashState.isOpen) {
      // Submit on Enter (without Shift) when panel is closed
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        onSubmit?.(value);
      }
      return;
    }

    // Panel is open - handle navigation
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < filteredCommands.length - 1 ? prev + 1 : 0
        );
        break;

      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev > 0 ? prev - 1 : filteredCommands.length - 1
        );
        break;

      case 'Enter':
      case 'Tab':
        e.preventDefault();
        if (filteredCommands.length > 0) {
          applyCommand(filteredCommands[selectedIndex]);
        }
        break;

      case 'Escape':
        e.preventDefault();
        setSlashState({ isOpen: false, slashIndex: -1, filter: '' });
        break;
    }
  }, [slashState.isOpen, filteredCommands, selectedIndex, applyCommand, onSubmit, value]);

  // Scroll selected item into view
  useEffect(() => {
    if (!listRef.current || !slashState.isOpen) return;
    const selectedEl = listRef.current.children[selectedIndex] as HTMLElement | undefined;
    selectedEl?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, slashState.isOpen]);

  // Click outside to dismiss
  useEffect(() => {
    if (!slashState.isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        textareaRef.current &&
        !textareaRef.current.contains(target)
      ) {
        setSlashState({ isOpen: false, slashIndex: -1, filter: '' });
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [slashState.isOpen]);

  // Recalculate position on window resize
  useEffect(() => {
    if (!slashState.isOpen) return;

    const handleResize = () => updatePanelPosition();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [slashState.isOpen, updatePanelPosition]);

  /**
   * Render the command panel with loading, empty, error, and list states.
   */
  const renderCommandPanel = () => {
    if (!slashState.isOpen) return null;

    return (
      <div
        ref={panelRef}
        className="command-panel"
        style={{ top: panelPosition.top, left: panelPosition.left }}
      >
        {/* Loading state */}
        {loading && (
          <div className="command-panel-status">
            <span className="command-panel-spinner" />
            <span>加载命令中...</span>
          </div>
        )}

        {/* Error state */}
        {error && !loading && (
          <div className="command-panel-status command-panel-error">
            <span>⚠️ {error}</span>
          </div>
        )}

        {/* Empty state (no commands loaded, or no matches) */}
        {!loading && !error && commands.length === 0 && (
          <div className="command-panel-status">
            <span>暂无可用命令</span>
          </div>
        )}

        {/* No matches */}
        {!loading && !error && commands.length > 0 && filteredCommands.length === 0 && (
          <div className="command-panel-status">
            <span>无匹配命令</span>
            <span className="command-panel-hint">按 Esc 关闭</span>
          </div>
        )}

        {/* Command list */}
        {!loading && !error && filteredCommands.length > 0 && (
          <>
            <ul ref={listRef} className="command-panel-list" role="listbox">
              {filteredCommands.map((cmd, index) => (
                <li
                  key={cmd.id}
                  role="option"
                  aria-selected={index === selectedIndex}
                  className={`command-panel-item ${index === selectedIndex ? 'selected' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault(); // Prevent textarea blur
                    applyCommand(cmd);
                  }}
                  onMouseEnter={() => setSelectedIndex(index)}
                >
                  <span className="command-panel-item-icon">{cmd.icon}</span>
                  <div className="command-panel-item-text">
                    <span className="command-panel-item-name">/{cmd.name}</span>
                    <span className="command-panel-item-desc">{cmd.description}</span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="command-panel-footer">
              <kbd>↑↓</kbd> 导航
              <kbd>Enter</kbd> 选择
              <kbd>Esc</kbd> 关闭
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="ai-command-input">
      <div className="ai-command-input-wrapper">
        <textarea
          ref={textareaRef}
          className="ai-command-textarea"
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
        />
        {renderCommandPanel()}
      </div>
      {/* Hidden mirror div for cursor position calculation */}
      <div ref={mirrorRef} className="ai-command-mirror" aria-hidden="true" />
    </div>
  );
};

export default AICommandInput;
