/**
 * Line-break removal (spec §7, remove-line-breaks-online). Pure; no DOM.
 * Breaks are CRLF, LF or a lone CR (old Mac files and some PDF exports);
 * they are normalised to LF before anything else.
 */
export type LineBreakMode = 'remove' | 'space' | 'keep-paragraphs';

/** A run of breaks plus the spaces and tabs around it. */
const BREAK_RUN = /[ \t]*\n[ \t\n]*/g;
/** One break plus the spaces and tabs around it (trailing spaces, indentation). */
const BREAK = /[ \t]*\n[ \t]*/g;
/** Breaks (and the blank lines they form) at the very start or end of the text. */
const EDGE_BREAKS = /^[ \t\n]*\n|\n[ \t\n]*$/g;
/** A paragraph gap: a break, an optional whitespace-only line, another break. */
const PARAGRAPH_GAP = /\n[ \t]*\n[ \t\n]*/;

/** Join lines with one space; edge breaks are dropped rather than turned into spaces. */
function joinWithSpaces(text: string): string {
  return text.replace(EDGE_BREAKS, '').replace(BREAK_RUN, ' ');
}

export function removeLineBreaks(text: string, mode: LineBreakMode): string {
  const lf = text.replace(/\r\n?/g, '\n');
  switch (mode) {
    case 'remove':
      return lf.replace(BREAK, '');
    case 'space':
      return joinWithSpaces(lf);
    case 'keep-paragraphs':
      return lf
        .split(PARAGRAPH_GAP)
        .map(joinWithSpaces)
        .filter((p) => p.trim() !== '')
        .join('\n\n');
  }
}
