import { describe, expect, it } from 'vitest';
import { removeLineBreaks } from '../../../../src/engines/text/line-breaks';

describe('removeLineBreaks', () => {
  it('remove: deletes every break (CRLF, LF, CR)', () => {
    expect(removeLineBreaks('a\r\nb\nc', 'remove')).toBe('abc');
    expect(removeLineBreaks('a\rb', 'remove')).toBe('ab');
  });

  it('remove: also deletes indentation and trailing spaces around each break', () => {
    // A wrapped, indented key or URL comes back in one piece.
    expect(removeLineBreaks('    abc123\n    def456\t\n    ghi', 'remove')).toBe('    abc123def456ghi');
    expect(removeLineBreaks('https://example.com/a-very- \n  long/path', 'remove')).toBe(
      'https://example.com/a-very-long/path',
    );
    // Spaces away from a break are untouched.
    expect(removeLineBreaks('a b\nc  d', 'remove')).toBe('a bc  d');
  });

  it('space: joins lines with a single space', () => {
    expect(removeLineBreaks('a\r\nb\nc', 'space')).toBe('a b c');
    expect(removeLineBreaks('a \nb', 'space')).toBe('a b');
    expect(removeLineBreaks('a\n\n\nb', 'space')).toBe('a b');
    expect(removeLineBreaks('a  \n  b', 'space')).toBe('a b');
  });

  it('space: adds no space for leading or trailing breaks', () => {
    expect(removeLineBreaks('\na\nb\n', 'space')).toBe('a b');
  });

  it('keep-paragraphs: joins lines inside a paragraph, keeps blank-line breaks', () => {
    expect(removeLineBreaks('a\nb\n\nc\nd', 'keep-paragraphs')).toBe('a b\n\nc d');
    expect(removeLineBreaks('a\r\nb\r\n \r\n\r\nc', 'keep-paragraphs')).toBe('a b\n\nc');
  });

  it('returns empty input unchanged', () => {
    expect(removeLineBreaks('', 'space')).toBe('');
  });
});
