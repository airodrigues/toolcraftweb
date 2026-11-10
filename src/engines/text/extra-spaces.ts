/**
 * Whitespace clean-up (spec §7, remove-extra-spaces-from-text). Pure; no DOM.
 * Line endings are normalised to LF. Options apply in this order:
 * tabs → space, collapse spaces, trim lines, remove empty lines.
 */
export type ExtraSpacesOptions = {
  /** Runs of spaces (regular or non-breaking) become one regular space. */
  collapseSpaces: boolean;
  /** Each tab becomes one space (collapse then merges runs). */
  tabsToSpace: boolean;
  /** Strip spaces and tabs at the start and end of every line. */
  trimLines: boolean;
  /** Drop lines that are empty or contain only whitespace. */
  removeEmptyLines: boolean;
};

export function removeExtraSpaces(text: string, opts: ExtraSpacesOptions): string {
  let lines = text.split(/\r\n|\r|\n/);

  if (opts.tabsToSpace) lines = lines.map((l) => l.replace(/\t/g, ' '));
  if (opts.collapseSpaces) lines = lines.map((l) => l.replace(/[  ]{2,}/g, ' '));
  if (opts.trimLines) lines = lines.map((l) => l.replace(/^[ \t ]+|[ \t ]+$/g, ''));
  if (opts.removeEmptyLines) lines = lines.filter((l) => l.trim() !== '');

  return lines.join('\n');
}
