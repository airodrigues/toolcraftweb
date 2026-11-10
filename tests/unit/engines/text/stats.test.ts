import { describe, expect, it } from 'vitest';
import { textStats } from '../../../../src/engines/text/stats';

describe('textStats', () => {
  it('counts characters, words and lines', () => {
    expect(textStats('hello world\nfoo')).toEqual({ chars: 15, words: 3, lines: 2 });
  });

  it('returns zeros for empty text', () => {
    expect(textStats('')).toEqual({ chars: 0, words: 0, lines: 0 });
  });

  it('counts an emoji as one character and CRLF as one break', () => {
    expect(textStats('\u{1F525} a\r\nb')).toEqual({ chars: 6, words: 3, lines: 2 });
  });
});
