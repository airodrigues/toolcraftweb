import { describe, expect, it } from 'vitest';
import { removeExtraSpaces } from '../../../../src/engines/text/extra-spaces';

const ALL = { collapseSpaces: true, tabsToSpace: true, trimLines: true, removeEmptyLines: true };
const NONE = { collapseSpaces: false, tabsToSpace: false, trimLines: false, removeEmptyLines: false };

describe('removeExtraSpaces', () => {
  it('applies every option', () => {
    expect(removeExtraSpaces('  a   b\t\tc  \n\n\n d ', ALL)).toBe('a b c\nd');
  });

  it('collapseSpaces alone collapses spaces and keeps tabs', () => {
    expect(removeExtraSpaces('a   b', { ...NONE, collapseSpaces: true })).toBe('a b');
    expect(removeExtraSpaces('a  \t\tb', { ...NONE, collapseSpaces: true })).toBe('a \t\tb');
  });

  it('tabsToSpace alone turns each tab into one space', () => {
    expect(removeExtraSpaces('a\t\tb', { ...NONE, tabsToSpace: true })).toBe('a  b');
  });

  it('trimLines alone trims each line but keeps empty lines', () => {
    expect(removeExtraSpaces('  a  \n\n\t b ', { ...NONE, trimLines: true })).toBe('a\n\nb');
  });

  it('removeEmptyLines treats whitespace-only lines as empty', () => {
    expect(removeExtraSpaces('a\n  \n\nb', { ...NONE, removeEmptyLines: true })).toBe('a\nb');
  });

  it('normalises CRLF to LF', () => {
    expect(removeExtraSpaces('a  b\r\nc', ALL)).toBe('a b\nc');
  });

  it('collapses non-breaking spaces together with regular ones', () => {
    expect(removeExtraSpaces('a   b', { ...NONE, collapseSpaces: true })).toBe('a b');
  });

  it('with no options returns the text unchanged', () => {
    expect(removeExtraSpaces(' a  b\t\n', NONE)).toBe(' a  b\t\n');
  });
});
