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
  // A ruler edge with "px" ticks turning into a larger "rem" step.
  'px-to-rem-converter':
    '<path d="M3.6 16.4h16.8"/><path d="M5.2 16.4v-2.2M7.4 16.4v-1.4M9.6 16.4v-2.2M11.8 16.4v-1.4"/><path d="M14.4 16.4V9.8M20.2 16.4V9.8"/><path d="M14.4 7.2c1.8-1.6 4-1.6 5.8 0"/><path d="m18.6 5.6 1.6 1.6-1.8 1.2"/>',
  // The same ruler, read the other way: a large step split into small ticks.
  'rem-to-px-converter':
    '<path d="M3.6 16.4h16.8"/><path d="M12.2 16.4v-2.2M14.4 16.4v-1.4M16.6 16.4v-2.2M18.8 16.4v-1.4"/><path d="M3.8 16.4V9.8M9.6 16.4V9.8"/><path d="M9.6 7.2c-1.8-1.6-4-1.6-5.8 0"/><path d="m5.4 5.6-1.6 1.6 1.8 1.2"/>',
  // A frame with a diagonal and a corner bracket: width against height.
  'aspect-ratio-calculator':
    '<rect x="3.6" y="6.2" width="16.8" height="11.6" rx=".6"/><path d="M4.4 17.1 19.6 6.9"/><path d="M15.4 9.4h2.6v2.6"/>',
  // A wide 16:9 screen on a small stand.
  'aspect-ratio-calculator-16-9':
    '<rect x="2.8" y="5.2" width="18.4" height="10.4" rx=".6"/><path d="M9.6 19.2h4.8M12 15.6v3.6"/><path d="M6 12.4V8.4h3.2"/>',
  // A squarer 4:3 frame, like an old monitor or a slide.
  'aspect-ratio-calculator-4-3':
    '<rect x="4.2" y="4.4" width="15.6" height="11.8" rx="1"/><path d="M8.8 19.6h6.4M12 16.2v3.4"/><path d="M7.4 13V8.2h3.4"/>',
  // A film strip with a speed gauge needle: frames against a rate.
  'video-bitrate-calculator':
    '<rect x="3.4" y="5.4" width="17.2" height="13.2" rx=".8"/><path d="M3.4 8.6h17.2M6.6 5.4v3.2M10.8 5.4v3.2M15 5.4v3.2M19.2 5.4v3.2"/><path d="M7.6 16.2a4.4 4.4 0 0 1 8.8 0"/><path d="M12 16.2l2.3-2.6"/>',
  // A card with a hard offset shadow behind it, and a dashed soft edge.
  'box-shadow-generator':
    '<rect x="3.6" y="3.6" width="12.8" height="12.8" rx=".6"/><path d="M16.4 7.4h3.8v12.8H7.4v-3.8"/><path d="M21.2 10.4v1.6M21.2 14.4v1.6M11.2 21.2h1.6M14.8 21.2h1.6"/>',
  // A vector curve between two anchor points, landing on a pixel grid.
  'svg-to-png':
    '<path d="M4.4 15.6c1.8-5.8 5.6-9.2 10.8-9.8"/><rect x="3" y="15.4" width="2.6" height="2.6"/><rect x="14.8" y="4.4" width="2.6" height="2.6"/><rect x="12.6" y="12.6" width="8.2" height="8.2" rx=".4"/><path d="M15.3 12.6v8.2M18.1 12.6v8.2M12.6 15.3h8.2M12.6 18.1h8.2"/>',
  // A vector curve between two anchors, landing on three nested squares (one per icon size).
  'svg-to-ico':
    '<path d="M3.8 11.6c1.4-4.4 4.4-7 8.4-7.4"/><rect x="2.6" y="11.4" width="2.4" height="2.4"/><rect x="11.8" y="3" width="2.4" height="2.4"/><rect x="11.4" y="11.4" width="9.4" height="9.4" rx=".5"/><rect x="14.2" y="14.2" width="6.6" height="6.6" rx=".4"/><rect x="16.8" y="16.8" width="4" height="4" rx=".3"/>',
  // A vector curve between two anchors, landing on a page with a folded corner.
  'svg-to-pdf':
    '<path d="M3.8 11.6c1.4-4.4 4.4-7 8.4-7.4"/><rect x="2.6" y="11.4" width="2.4" height="2.4"/><rect x="11.8" y="3" width="2.4" height="2.4"/><path d="M11.6 10.8h5.6l3.2 3.2v6.8c0 .4-.3.6-.6.6h-7.6c-.4 0-.6-.2-.6-.6z"/><path d="M17.2 10.8v3.2h3.2"/><path d="M13.8 17h4.4M13.8 19h3"/>',
  // A pixel grid with an arrow down to three nested squares (one per icon size).
  'png-to-ico':
    '<rect x="3.2" y="3.2" width="7.6" height="7.6" rx=".4"/><path d="M5.7 3.2v7.6M8.3 3.2v7.6M3.2 5.7h7.6M3.2 8.3h7.6"/><path d="M7 13.4v3.2c0 .9.6 1.4 1.4 1.4h1.8M8.8 16.4l1.6 1.6-1.6 1.6"/><rect x="11.4" y="11.4" width="9.4" height="9.4" rx=".5"/><rect x="14.2" y="14.2" width="6.6" height="6.6" rx=".4"/><rect x="16.8" y="16.8" width="4" height="4" rx=".3"/>',
  // A pixel grid with an arrow down to a rounded tile marked with a W (WebP).
  'png-to-webp':
    '<rect x="3.2" y="3.2" width="7.6" height="7.6" rx=".4"/><path d="M5.7 3.2v7.6M8.3 3.2v7.6M3.2 5.7h7.6M3.2 8.3h7.6"/><path d="M7 13.4v3.2c0 .9.6 1.4 1.4 1.4h1.8M8.8 16.4l1.6 1.6-1.6 1.6"/><rect x="11.6" y="11.6" width="9.2" height="9.2" rx="2.2"/><path d="M13.6 14.4l1.3 4 1.3-3 1.3 3 1.3-4"/>',
  // The W tile with an arrow down to a pixel grid (PNG).
  'webp-to-png':
    '<rect x="3.2" y="3.2" width="9.2" height="9.2" rx="2.2"/><path d="M5.2 6l1.3 4 1.3-3 1.3 3 1.3-4"/><path d="M7.6 13.6v3c0 .9.6 1.4 1.4 1.4h2.4M11 16.4l1.6 1.6-1.6 1.6"/><rect x="13.2" y="13.2" width="7.6" height="7.6" rx=".4"/><path d="M15.7 13.2v7.6M18.3 13.2v7.6M13.2 15.7h7.6M13.2 18.3h7.6"/>',
};
