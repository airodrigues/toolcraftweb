/**
 * URL slugs (spec §7, slugify-text-online). Pure; no DOM.
 *
 * NFKD splits accented letters into base letter + combining mark and expands
 * compatibility forms (ligatures, full-width letters); the marks are then
 * stripped. Apostrophes are deleted so contractions stay one word ("don't" →
 * "dont"). Latin letters that do not decompose get a fixed transliteration.
 * Every run of anything other than ASCII letters and digits becomes one
 * separator.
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
  ı: 'i',
  ð: 'd',
  Ð: 'D',
  þ: 'th',
  Þ: 'Th',
  ħ: 'h',
  Ħ: 'H',
  ŋ: 'n',
  Ŋ: 'N',
  ĸ: 'k',
  ŧ: 't',
  Ŧ: 'T',
};
const SPECIAL = new RegExp(`[${Object.keys(TRANSLITERATE).join('')}]`, 'g');
/** Apostrophe, left/right single quotes and the modifier letters ʻ (okina) and ʼ. */
const APOSTROPHES = /['‘’ʻʼ]/g;

export function slugify(text: string, opts: SlugifyOptions = {}): string {
  const separator = opts.separator ?? '-';
  const lowercase = opts.lowercase ?? true;

  let s = text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(APOSTROPHES, '')
    .replace(SPECIAL, (c) => TRANSLITERATE[c] ?? c)
    .replace(/[^A-Za-z0-9]+/g, separator);

  s = s.replace(separator === '-' ? /^-+|-+$/g : /^_+|_+$/g, '');
  return lowercase ? s.toLowerCase() : s;
}

/**
 * One slug per input line, joined with LF. Line N of the output is the slug of
 * line N of the input, so a blank line (or one with nothing to keep) gives an
 * empty line and a pasted column comes back aligned row for row.
 */
export function slugifyLines(text: string, opts: SlugifyOptions = {}): string {
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => slugify(line, opts))
    .join('\n');
}
