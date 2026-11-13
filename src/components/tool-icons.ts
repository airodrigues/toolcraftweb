/**
 * Inner SVG markup (24×24 viewBox, drawn for a 1.5px round stroke) per tool
 * slug. Each tool task adds its own entry; ToolIcon falls back to WRENCH.
 * Keep shapes simple and slightly irregular: the "hand-drawn" motif (spec §8).
 */
export const WRENCH =
  '<path d="M14.7 4.1a4.7 4.7 0 0 0-4.4 6.2l-6.1 6.1a1.9 1.9 0 0 0 2.7 2.7l6.1-6.1a4.7 4.7 0 0 0 6.2-4.4c0-.3 0-.6-.1-.9l-2.7 2.6-2.3-.4-.4-2.3 2.6-2.7c-.5-.6-1-.8-1.6-.8z"/>';

export const TOOL_ICONS: Record<string, string> = {
  // Two text lines joined by a hooked return arrow.
  'remove-line-breaks-online':
    '<path d="M4 6.2h11.5"/><path d="M4 11.8h7"/><path d="M19.6 5.8v6.4c0 1.9-1.3 3.2-3.2 3.2H6.5"/><path d="M9.3 12.6 6.4 15.4l2.9 2.9"/>',
  // A line of text with gaps squeezed together by two inward arrows.
  'remove-extra-spaces-from-text':
    '<path d="M3.8 9.2h3.6"/><path d="M10.2 9.2h3.6"/><path d="M16.6 9.2h3.6"/><path d="M4.4 15.6h4.2l-1.6-1.6M8.6 15.6 7 17.2"/><path d="M19.6 15.6h-4.2l1.6-1.6M15.4 15.6l1.6 1.6"/>',
  // A link chain over a hyphen-joined baseline.
  'slugify-text-online':
    '<path d="M10.2 13.8a3.2 3.2 0 0 0 4.6.1l3-3a3.2 3.2 0 0 0-4.6-4.6l-1.1 1.1"/><path d="M13.8 10.2a3.2 3.2 0 0 0-4.6-.1l-3 3a3.2 3.2 0 0 0 4.6 4.6l1.1-1.1"/><path d="M3.8 20.2h4.6M10.6 20.2h2.8M15.6 20.2h4.6"/>',
  // An opening brace feeding a small table.
  'json-to-csv':
    '<path d="M6.6 4.4c-1.6 0-2.3.8-2.3 2.2v2.5c0 1.2-.6 2-1.8 2.4 1.2.5 1.8 1.2 1.8 2.5v2.4c0 1.4.7 2.2 2.3 2.2"/><rect x="10.6" y="5.8" width="10" height="12.4" rx=".8"/><path d="M10.6 10h10M10.6 14.1h10M15.6 5.8v12.4"/>',
  // A small table feeding a closing brace.
  'csv-to-json':
    '<rect x="3.4" y="5.8" width="10" height="12.4" rx=".8"/><path d="M3.4 10h10M3.4 14.1h10M8.4 5.8v12.4"/><path d="M17.4 4.4c1.6 0 2.3.8 2.3 2.2v2.5c0 1.2.6 2 1.8 2.4-1.2.5-1.8 1.2-1.8 2.5v2.4c0 1.4-.7 2.2-2.3 2.2"/>',
  // Indented "- key" lines beside a closing brace.
  'yaml-to-json':
    '<path d="M3.6 6.4h1.8M7.4 6.4h5.2M5.6 11h1.8M9.6 11h3.4M5.6 15.6h1.8M9.6 15.6h2.6"/><path d="M17.2 4.4c1.6 0 2.3.8 2.3 2.2v2.5c0 1.2.6 2 1.8 2.4-1.2.5-1.8 1.2-1.8 2.5v2.4c0 1.4-.7 2.2-2.3 2.2"/>',
  // A tag with a dashed ID strip and a fingerprint-like hole.
  'uuid-v4-generator':
    '<path d="M3.9 6.2c0-1.2.9-2.1 2.1-2.1h7.3l6.8 6.9c.8.8.8 2.1 0 2.9l-6.4 6.4c-.8.8-2.1.8-2.9 0L3.9 13.4z"/><circle cx="8.3" cy="8.5" r="1.4"/><path d="M8.6 13.4l1.4 1.4M11.4 10.6l1.4 1.4M14.2 7.8l.8.8"/>',
};
