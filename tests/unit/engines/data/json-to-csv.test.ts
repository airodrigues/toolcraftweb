import { describe, expect, it } from 'vitest';
import { jsonToCsv, jsonErrorPosition } from '../../../../src/engines/data/json-to-csv';

function value<T>(r: { ok: true; value: T } | { ok: false; error: unknown }): T {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r.error)}`);
  return r.value;
}

describe('jsonToCsv', () => {
  it('writes a header row and RFC 4180 rows with CRLF endings', () => {
    const r = value(jsonToCsv('[{"a":1,"b":"x"},{"a":2,"b":"y,z"}]', { delimiter: ',' }));
    expect(r.csv).toBe('a,b\r\n1,x\r\n2,"y,z"');
    expect(r.headers).toEqual(['a', 'b']);
    expect(r.rows).toEqual([
      ['1', 'x'],
      ['2', 'y,z'],
    ]);
  });

  it('flattens nested objects to dot-notation and JSON-stringifies arrays', () => {
    const r = value(jsonToCsv('[{"user":{"address":{"city":"Lisbon"}},"tags":["a","b"]}]', { delimiter: ',' }));
    expect(r.headers).toEqual(['user.address.city', 'tags']);
    expect(r.rows).toEqual([['Lisbon', '["a","b"]']]);
    expect(r.csv).toBe('user.address.city,tags\r\nLisbon,"[""a"",""b""]"');
  });

  it('treats a single object as one row', () => {
    const r = value(jsonToCsv('{"a":1}', { delimiter: ',' }));
    expect(r.headers).toEqual(['a']);
    expect(r.rows).toEqual([['1']]);
  });

  it('takes the union of keys in first-seen order and leaves gaps empty', () => {
    const r = value(jsonToCsv('[{"a":1},{"b":2}]', { delimiter: ',' }));
    expect(r.headers).toEqual(['a', 'b']);
    expect(r.rows).toEqual([
      ['1', ''],
      ['', '2'],
    ]);
  });

  it('rejects an array of non-objects', () => {
    const r = jsonToCsv('[1,2]', { delimiter: ',' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain('array of objects');
  });

  it('rejects invalid JSON with a line and column', () => {
    const r = jsonToCsv('{bad', { delimiter: ',' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.line).toBe(1);
      expect(typeof r.error.column).toBe('number');
    }
  });

  it('reports the line of an error further down', () => {
    const r = jsonToCsv('[\n  {"a": 1},\n  {"a": }\n]', { delimiter: ',' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.line).toBe(3);
  });

  it('rejects empty input', () => {
    const r = jsonToCsv('  \n', { delimiter: ',' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toBe('Input is empty');
  });

  it('escapes quotes and keeps newlines inside a quoted cell', () => {
    const r = value(jsonToCsv('{"q":"say \\"hi\\"\\nok"}', { delimiter: ',' }));
    expect(r.csv).toBe('q\r\n"say ""hi""\nok"');
  });

  it('writes null as an empty cell and booleans as true/false', () => {
    const r = value(jsonToCsv('[{"n":null,"t":true,"f":false}]', { delimiter: ',' }));
    expect(r.rows).toEqual([['', 'true', 'false']]);
  });

  it('uses the chosen delimiter and quotes cells that contain it', () => {
    expect(value(jsonToCsv('[{"a":"1;2","b":3}]', { delimiter: ';' })).csv).toBe('a;b\r\n"1;2";3');
    expect(value(jsonToCsv('[{"a":"x y","b":3}]', { delimiter: '\t' })).csv).toBe('a\tb\r\nx y\t3');
  });

  it('keeps an empty nested object as an empty cell', () => {
    const r = value(jsonToCsv('[{"a":{},"b":1}]', { delimiter: ',' }));
    expect(r.headers).toEqual(['a', 'b']);
    expect(r.rows).toEqual([['', '1']]);
  });

  it('quotes an empty cell when there is only one column, so a blank row is not lost', () => {
    // An unquoted empty one-column row is a blank line, which CSV readers skip
    // (and a trailing one is collapsed by the download's final-newline rule).
    expect(value(jsonToCsv('[{"a":1},{"a":null}]', { delimiter: ',' })).csv).toBe('a\r\n1\r\n""');
    expect(value(jsonToCsv('[{"a":""},{"a":"x"}]', { delimiter: ',' })).csv).toBe('a\r\n""\r\nx');
    expect(value(jsonToCsv('[{"":1}]', { delimiter: ',' })).csv).toBe('""\r\n1');
    // With two or more columns the delimiters keep the row, so empty cells stay bare.
    expect(value(jsonToCsv('[{"a":1,"b":null}]', { delimiter: ',' })).csv).toBe('a,b\r\n1,');
  });
});

describe('jsonErrorPosition', () => {
  it('reads the V8 "position N" form', () => {
    expect(jsonErrorPosition('ab\ncd', 'Unexpected token in JSON at position 4')).toEqual({ line: 2, column: 2 });
  });

  it('reads the "line L column C" form', () => {
    expect(jsonErrorPosition('', 'JSON Parse error: line 3 column 7')).toEqual({ line: 3, column: 7 });
  });

  it('returns undefined when the message has no position', () => {
    expect(jsonErrorPosition('x', 'JSON Parse error: Unexpected identifier "x"')).toBeUndefined();
  });
});
