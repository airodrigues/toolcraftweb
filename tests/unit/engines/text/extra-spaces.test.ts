import { describe, expect, it } from 'vitest';
import { removeExtraSpaces } from '../../../../src/engines/text/extra-spaces';

const ALL = { normalizeSpaces: true, collapseSpaces: true, tabsToSpace: true, trimLines: true, removeEmptyLines: true };
const NONE = {
  normalizeSpaces: false,
  collapseSpaces: false,
  tabsToSpace: false,
  trimLines: false,
  removeEmptyLines: false,
};

const NBSP = '\u00A0';
const NARROW_NBSP = '\u202F';
const ZWSP = '\u200B';
const BOM = '\uFEFF';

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

  it('with no options returns the text unchanged apart from line endings', () => {
    expect(removeExtraSpaces(` a  b\t\n${NBSP}x${ZWSP}`, NONE)).toBe(` a  b\t\n${NBSP}x${ZWSP}`);
  });

  describe('special spaces', () => {
    it('normalizeSpaces turns a single non-breaking space into a regular space', () => {
      // The VLOOKUP case: "Acme<NBSP>Corp" must match "Acme Corp".
      expect(removeExtraSpaces(`Acme${NBSP}Corp`, { ...NONE, normalizeSpaces: true })).toBe('Acme Corp');
      expect(removeExtraSpaces(`Acme${NBSP}Corp`, ALL)).toBe('Acme Corp');
    });

    it('normalizes the narrow no-break space, thin/en/em spaces and the ideographic space', () => {
      const input = `9:30${NARROW_NBSP}AM|a\u2009b|a\u2002b|a\u2003b|a\u3000b|a\u205Fb|a\u1680b`;
      expect(removeExtraSpaces(input, { ...NONE, normalizeSpaces: true })).toBe('9:30 AM|a b|a b|a b|a b|a b|a b');
    });

    it('deletes zero-width spaces, word joiners and a byte order mark', () => {
      expect(removeExtraSpaces(`${BOM}Hello${ZWSP}world\u2060!`, { ...NONE, normalizeSpaces: true })).toBe(
        'Helloworld!',
      );
    });

    it('keeps zero-width joiners, which build emoji and some scripts', () => {
      const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
      expect(removeExtraSpaces(family, ALL)).toBe(family);
    });

    it('collapse treats special spaces as spaces even when normalize is off', () => {
      expect(removeExtraSpaces(`a ${NBSP}${NARROW_NBSP} b`, { ...NONE, collapseSpaces: true })).toBe('a b');
      expect(removeExtraSpaces(`a${NBSP}b`, { ...NONE, collapseSpaces: true })).toBe(`a${NBSP}b`);
    });

    it('trim removes special and zero-width spaces at line edges', () => {
      expect(removeExtraSpaces(`${BOM}${NBSP} a ${NARROW_NBSP}${ZWSP}`, { ...NONE, trimLines: true })).toBe('a');
    });

    it('removeEmptyLines treats lines of special spaces as empty', () => {
      expect(removeExtraSpaces(`a\n${NBSP}${ZWSP}\nb`, { ...NONE, removeEmptyLines: true })).toBe('a\nb');
    });
  });
});
