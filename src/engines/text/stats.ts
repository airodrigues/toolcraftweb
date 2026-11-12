/**
 * Character, word and line counts for the text tools' stats line.
 * Characters are user-perceived characters (grapheme clusters): an emoji
 * counts once, even a flag, a skin-tone or a family (ZWJ) emoji, and so does
 * a letter followed by a combining accent. A Windows CRLF line break is one
 * grapheme, so it counts as one character, like LF. Words are runs of
 * non-whitespace.
 */
export type TextStats = { chars: number; words: number; lines: number };

const segmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;

function countGraphemes(text: string): number {
  let n = 0;
  if (segmenter) {
    for (const _ of segmenter.segment(text)) n++;
  } else {
    // Old browsers without Intl.Segmenter: code points, so an emoji is never counted as two.
    for (const _ of text) n++;
  }
  return n;
}

export function textStats(text: string): TextStats {
  if (text === '') return { chars: 0, words: 0, lines: 0 };
  const chars = countGraphemes(text);
  const words = text.match(/\S+/g)?.length ?? 0;
  const lines = text.split(/\r\n|\r|\n/).length;
  return { chars, words, lines };
}
