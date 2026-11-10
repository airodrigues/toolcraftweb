import { describe, expect, it } from 'vitest';
import { removeLineBreaks } from '../../../../src/engines/text/line-breaks';

describe('removeLineBreaks', () => {
  it('remove: deletes every break (CRLF, LF, CR)', () => {
    expect(removeLineBreaks('a\r\nb\nc', 'remove')).toBe('abc');
    expect(removeLineBreaks('a\rb', 'remove')).toBe('ab');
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
