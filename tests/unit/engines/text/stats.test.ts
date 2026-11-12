import { describe, expect, it } from 'vitest';
import { textStats } from '../../../../src/engines/text/stats';

describe('textStats', () => {
  it('counts characters, words and lines', () => {
    expect(textStats('hello world\nfoo')).toEqual({ chars: 15, words: 3, lines: 2 });
  });

  it('returns zeros for empty text', () => {
    expect(textStats('')).toEqual({ chars: 0, words: 0, lines: 0 });
  });

  it('counts an emoji as one character, and a CRLF as one character and one break', () => {
    expect(textStats('\u{1F525} a\r\nb')).toEqual({ chars: 5, words: 3, lines: 2 });
  });

  it('counts combined emoji and accented letters as one character each', () => {
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'; // ZWJ sequence
    const flag = '\u{1F1F5}\u{1F1F9}'; // regional-indicator pair
    const thumbs = '\u{1F44D}\u{1F3FD}'; // skin-tone modifier
    const decomposed = 'e\u0301'; // e + combining acute accent
    expect(textStats(family).chars).toBe(1);
    expect(textStats(`${flag} ${thumbs} ${decomposed}`).chars).toBe(5);
  });
});
