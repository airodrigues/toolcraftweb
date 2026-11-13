import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { csvToJson } from '../../../../src/engines/data/csv-to-json';

const read = (name: string) => readFileSync(new URL(`../../../fixtures/${name}`, import.meta.url), 'utf8');

describe('csvToJson', () => {
  it('Excel export: strips the BOM, detects ";" and keeps a quoted newline', () => {
    const text = read('excel-export.csv');
    expect(text.charCodeAt(0)).toBe(0xfeff); // the fixture really has a BOM
    const r = csvToJson(text, { header: true, inferTypes: true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.detectedDelimiter).toBe(';');
    expect(r.value.data).toEqual([
      { name: 'Ana', age: 30, note: 'line1\r\nline2' },
      { name: 'Bo', age: 'x', note: '' },
    ]);
    expect(Object.keys(r.value.data[0] as object)[0]).toBe('name');
  });

  it('without a header row returns arrays of strings', () => {
    const r = csvToJson('a,b\n1,true', { header: false, inferTypes: false });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.data).toEqual([
        ['a', 'b'],
        ['1', 'true'],
      ]);
      expect(r.value.detectedDelimiter).toBe(',');
    }
  });

  it('infers numbers and booleans when asked; empty cells stay empty strings', () => {
    const r = csvToJson('n,b,e\n1.5,true,\n', { header: true, inferTypes: true });
    expect(r.ok && r.value.data).toEqual([{ n: 1.5, b: true, e: '' }]);
  });

  it('type inference keeps leading zeros, unsafe integers, dates and padded values as text', () => {
    const r = csvToJson(
      'zip,big,neg,exp,up,date,pad\n02134,9007199254740993,-4,1e3,FALSE,2026-11-10T00:00:00Z, 7\n',
      { header: true, inferTypes: true },
    );
    expect(r.ok && r.value.data).toEqual([
      { zip: '02134', big: '9007199254740993', neg: -4, exp: 1000, up: false, date: '2026-11-10T00:00:00Z', pad: ' 7' },
    ]);
  });

  it('honours an explicit delimiter', () => {
    const r = csvToJson('a|b\n1|2', { header: true, inferTypes: false, delimiter: '|' });
    expect(r.ok && r.value).toEqual({ data: [{ a: '1', b: '2' }], detectedDelimiter: '|' });
  });

  it('detects tab-separated input', () => {
    const r = csvToJson('a\tb\n1\t2', { header: true, inferTypes: false });
    expect(r.ok && r.value.detectedDelimiter).toBe('\t');
  });

  it('skips blank lines', () => {
    const r = csvToJson('a,b\n1,2\n\n   \n3,4\n', { header: true, inferTypes: true });
    expect(r.ok && r.value.data).toEqual([
      { a: 1, b: 2 },
      { a: 3, b: 4 },
    ]);
  });

  it('rejects empty input', () => {
    for (const text of ['', '\uFEFF', '  \n ']) {
      const r = csvToJson(text, { header: true, inferTypes: true });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.message).toBe('Input is empty');
    }
  });

  it('reports text after a closing quote as malformed, with its line', () => {
    const r = csvToJson('a,b\n1,"x"y\n2,3', { header: true, inferTypes: false });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.message).toMatch(/quote/i);
      expect(r.error.message).not.toMatch(/never closed/);
      expect(r.error.line).toBe(2);
    }
  });

  it('keeps a column named __proto__ (renamed __proto___1, like a duplicate) instead of dropping it', () => {
    const r = csvToJson('__proto__,b\nx,1', { header: true, inferTypes: true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.data).toEqual([{ __proto___1: 'x', b: 1 }]);
    expect(Object.getPrototypeOf(r.value.data[0])).toBe(Object.prototype);
    const raw = csvToJson('__proto__\nx', { header: true, inferTypes: false });
    expect(raw.ok && JSON.stringify(raw.value.data)).toBe('[{"__proto___1":"x"}]');
  });

  it('reports an unclosed quote with a line number', () => {
    const r = csvToJson('a,b\n1,"open\n2,3', { header: true, inferTypes: false });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.message).toMatch(/quote/i);
      expect(r.error.line).toBe(2);
    }
  });
});
