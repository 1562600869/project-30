/**
 * Represents a single AI command that can be triggered via the slash command palette.
 */
export interface AICommand {
  /** Unique identifier for the command */
  id: string;
  /** Display name shown in the command palette (e.g., "翻译") */
  name: string;
  /** Description of what the command does */
  description: string;
  /** Emoji or icon to display next to the command name */
  icon: string;
}

/**
 * Position coordinates for placing the command panel relative to the textarea.
 */
export interface CommandPanelPosition {
  top: number;
  left: number;
}

/**
 * State of the slash command detection.
 */
export interface SlashState {
  /** Whether the command panel is currently open */
  isOpen: boolean;
  /** The index of the '/' character in the input value */
  slashIndex: number;
  /** The current filter text typed after the '/' */
  filter: string;
}
