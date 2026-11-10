/**
 * Inner SVG markup (24×24 viewBox, drawn for a 1.5px round stroke) per tool
 * slug. Each tool task adds its own entry; ToolIcon falls back to WRENCH.
 * Keep shapes simple and slightly irregular: the "hand-drawn" motif (spec §8).
 */
export const WRENCH =
  '<path d="M14.7 4.1a4.7 4.7 0 0 0-4.4 6.2l-6.1 6.1a1.9 1.9 0 0 0 2.7 2.7l6.1-6.1a4.7 4.7 0 0 0 6.2-4.4c0-.3 0-.6-.1-.9l-2.7 2.6-2.3-.4-.4-2.3 2.6-2.7c-.5-.6-1-.8-1.6-.8z"/>';

export const TOOL_ICONS: Record<string, string> = {};
