/**
 * Character, word and line counts for the text tools' stats line.
 * Characters are Unicode code points (an emoji counts once; a CRLF counts
 * as two, as most editors do). Words are runs of non-whitespace.
 */
export type TextStats = { chars: number; words: number; lines: number };

export function textStats(text: string): TextStats {
  if (text === '') return { chars: 0, words: 0, lines: 0 };
  let chars = 0;
  for (const _ of text) chars++;
  const words = text.match(/\S+/g)?.length ?? 0;
  const lines = text.split(/\r\n|\r|\n/).length;
  return { chars, words, lines };
}
