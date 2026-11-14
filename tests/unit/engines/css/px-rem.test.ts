import { describe, expect, it } from 'vitest';
import {
  convertBatch,
  formatBatch,
  formatNumber,
  parseNumber,
  parseValue,
  pxToRem,
  remToPx,
} from '../../../../src/engines/css/px-rem';

describe('parseNumber', () => {
  it.each([
    ['12', 12],
    [' 1.5 ', 1.5],
    ['12,5', 12.5],
    ['12px', 12],
    ['1.5rem', 1.5],
    ['-2', -2],
    ['.5', 0.5],
    ['0', 0],
    ['24 PX', 24],
  ])('accepts %j', (input, expected) => {
    expect(parseNumber(input)).toBe(expected);
  });

  it.each(['', '   ', 'abc', '1.2.3', '1,2,3', '1,5.2', '12em', 'px', '1e3', 'Infinity', 'NaN', '--2', '12 px rem'])(
    'rejects %j',
    (input) => {
      expect(parseNumber(input)).toBeNull();
    },
  );
});

describe('formatNumber', () => {
  it('keeps at most 4 decimals and trims trailing zeros', () => {
    expect(formatNumber(0.3333333)).toBe('0.3333');
    expect(formatNumber(2.5)).toBe('2.5');
    expect(formatNumber(2.0)).toBe('2');
    expect(formatNumber(0.09375)).toBe('0.0938');
    expect(formatNumber(1.00004)).toBe('1');
  });

  it('never shows -0', () => {
    expect(formatNumber(-0)).toBe('0');
    expect(formatNumber(-0.00001)).toBe('0');
    expect(formatNumber(-0.78125)).toBe('-0.7813');
  });
});

describe('pxToRem / remToPx', () => {
  it('divides or multiplies by the root font size', () => {
    expect(pxToRem(24, 16)).toBe(1.5);
    expect(remToPx(1.5, 16)).toBe(24);
    expect(pxToRem(24, 10)).toBe(2.4);
    expect(remToPx(2, 10)).toBe(20);
  });

  it('rejects a root font size that is not above 0', () => {
    expect(() => pxToRem(16, 0)).toThrow(RangeError);
    expect(() => remToPx(1, -16)).toThrow(RangeError);
    expect(() => pxToRem(16, Number.NaN)).toThrow(RangeError);
  });
});

describe('parseValue', () => {
  it('accepts a bare number or the input unit', () => {
    expect(parseValue('24', 'px')).toEqual({ ok: true, value: 24 });
    expect(parseValue('24px', 'px')).toEqual({ ok: true, value: 24 });
    expect(parseValue('1.5rem', 'rem')).toEqual({ ok: true, value: 1.5 });
  });

  it('rejects the other unit instead of converting it as if it were the input unit', () => {
    expect(parseValue('1.5rem', 'px')).toEqual({ ok: false, error: { message: 'Already in rem' } });
    expect(parseValue('24px', 'rem')).toEqual({ ok: false, error: { message: 'Already in px' } });
  });

  it('rejects text', () => {
    expect(parseValue('abc', 'px')).toEqual({ ok: false, error: { message: 'Not a number' } });
  });
});

describe('convertBatch', () => {
  it('converts one value per line and skips blank lines', () => {
    expect(convertBatch('12px\n 1.5 \n12,5\nabc\n\n', 'px-to-rem', 16)).toEqual([
      { input: '12px', output: '0.75rem' },
      { input: '1.5', output: '0.0938rem' },
      { input: '12,5', output: '0.7813rem' },
      { input: 'abc', output: null, error: 'Not a number' },
    ]);
  });

  it('converts rem to px, CRLF included', () => {
    expect(convertBatch('1.5rem\r\n0.125\r\n2px', 'rem-to-px', 16)).toEqual([
      { input: '1.5rem', output: '24px' },
      { input: '0.125', output: '2px' },
      { input: '2px', output: null, error: 'Already in px' },
    ]);
  });

  it('returns nothing for blank text', () => {
    expect(convertBatch(' \n\n', 'px-to-rem', 16)).toEqual([]);
  });
});

describe('formatBatch', () => {
  it('writes one result per line; a line that failed becomes a CSS comment', () => {
    expect(formatBatch(convertBatch('12\n\nabc\n1.5rem', 'px-to-rem', 16))).toBe(
      '0.75rem\n/* abc: Not a number */\n/* 1.5rem: Already in rem */',
    );
  });
});
