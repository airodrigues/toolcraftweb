/**
 * URL slugs (spec §7, slugify-text-online). Pure; no DOM.
 *
 * NFKD splits accented letters into base letter + combining mark and expands
 * compatibility forms (ligatures, full-width letters); the marks are then
 * stripped. Letters that do not decompose get a fixed transliteration. Every
 * run of anything other than ASCII letters and digits becomes one separator.
 */
export type SlugSeparator = '-' | '_';
export type SlugifyOptions = { separator?: SlugSeparator; lowercase?: boolean };

const TRANSLITERATE: Record<string, string> = {
  ß: 'ss',
  ẞ: 'SS',
  æ: 'ae',
  Æ: 'AE',
  ø: 'o',
  Ø: 'O',
  œ: 'oe',
  Œ: 'OE',
  đ: 'd',
  Đ: 'D',
  ł: 'l',
  Ł: 'L',
};
const SPECIAL = new RegExp(`[${Object.keys(TRANSLITERATE).join('')}]`, 'g');

export function slugify(text: string, opts: SlugifyOptions = {}): string {
  const separator = opts.separator ?? '-';
  const lowercase = opts.lowercase ?? true;

  let s = text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(SPECIAL, (c) => TRANSLITERATE[c] ?? c)
    .replace(/[^A-Za-z0-9]+/g, separator);

  s = s.replace(separator === '-' ? /^-+|-+$/g : /^_+|_+$/g, '');
  return lowercase ? s.toLowerCase() : s;
}

/** One slug per non-blank input line, joined with LF. */
export function slugifyLines(text: string, opts: SlugifyOptions = {}): string {
  return text
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => slugify(line, opts))
    .join('\n');
}
