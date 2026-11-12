/**
 * Whitespace clean-up (spec §7, remove-extra-spaces-from-text). Pure; no DOM.
 * Line endings are normalised to LF. Options apply in this order:
 * special spaces → space, tabs → space, collapse spaces, trim lines,
 * remove empty lines.
 */
export type ExtraSpacesOptions = {
  /**
   * Unicode spaces that look like a space but are not U+0020 (no-break,
   * narrow no-break, thin/en/em, ideographic…) become a regular space, and
   * invisible zero-width spaces, word joiners and BOMs are deleted.
   */
  normalizeSpaces: boolean;
  /** Runs of two or more spaces (regular or special) become one regular space. */
  collapseSpaces: boolean;
  /** Each tab becomes one space (collapse then merges runs). */
  tabsToSpace: boolean;
  /** Strip spaces, tabs, special and zero-width spaces at the start and end of every line. */
  trimLines: boolean;
  /** Drop lines that are empty or contain only whitespace. */
  removeEmptyLines: boolean;
};

/**
 * Unicode space separators other than U+0020 (category Zs): no-break space,
 * Ogham space mark, en quad … hair space, narrow no-break space, medium
 * mathematical space and ideographic space.
 */
const SPECIAL = '\\u00A0\\u1680\\u2000-\\u200A\\u202F\\u205F\\u3000';
/**
 * Invisible characters with no width that break matching: zero-width space,
 * word joiner and zero-width no-break space (BOM). Zero-width (non-)joiners
 * U+200C/U+200D are kept: emoji sequences and several scripts need them.
 */
const ZERO_WIDTH = '\\u200B\\u2060\\uFEFF';

const SPECIAL_RE = new RegExp(`[${SPECIAL}]`, 'g');
const ZERO_WIDTH_RE = new RegExp(`[${ZERO_WIDTH}]`, 'g');
const SPACE_RUN = new RegExp(`[ ${SPECIAL}]{2,}`, 'g');
const EDGES = new RegExp(`^[ \\t${SPECIAL}${ZERO_WIDTH}]+|[ \\t${SPECIAL}${ZERO_WIDTH}]+$`, 'g');
const BLANK = new RegExp(`^[\\s${ZERO_WIDTH}]*$`);

export function removeExtraSpaces(text: string, opts: ExtraSpacesOptions): string {
  let lines = text.split(/\r\n|\r|\n/);

  if (opts.normalizeSpaces) lines = lines.map((l) => l.replace(SPECIAL_RE, ' ').replace(ZERO_WIDTH_RE, ''));
  if (opts.tabsToSpace) lines = lines.map((l) => l.replace(/\t/g, ' '));
  if (opts.collapseSpaces) lines = lines.map((l) => l.replace(SPACE_RUN, ' '));
  if (opts.trimLines) lines = lines.map((l) => l.replace(EDGES, ''));
  if (opts.removeEmptyLines) lines = lines.filter((l) => !BLANK.test(l));

  return lines.join('\n');
}
