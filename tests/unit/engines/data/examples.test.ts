/**
 * Each data tool page shows an Example (input → output) and csv-to-json a
 * delimiter-detection table. They must match what the engines do, so a
 * behaviour change cannot leave stale copy. (Text tools: ../text/examples.test.ts.)
 */
import { describe, expect, it } from 'vitest';
import { csvToJson } from '../../../../src/engines/data/csv-to-json';
import { formatJson } from '../../../../src/engines/data/format-json';
import { jsonToCsv } from '../../../../src/engines/data/json-to-csv';
import { yamlToJson } from '../../../../src/engines/data/yaml-to-json';
import csvToJsonTool from '../../../../src/data/tools/csv-to-json';
import jsonToCsvTool from '../../../../src/data/tools/json-to-csv';
import yamlToJsonTool from '../../../../src/data/tools/yaml-to-json';

describe('data tool page examples match the engines', () => {
  it('json-to-csv (comma; rows end with CRLF, shown as plain line breaks)', () => {
    const ex = jsonToCsvTool.content.example!;
    const r = jsonToCsv(ex.input, { delimiter: ',' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.csv.replace(/\r\n/g, '\n')).toBe(ex.output);
  });

  it('csv-to-json (auto-detect, header row, type detection, pretty)', () => {
    const ex = csvToJsonTool.content.example!;
    const r = csvToJson(ex.input, { header: true, inferTypes: true });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.detectedDelimiter).toBe(';');
      expect(formatJson(r.value.data, 2)).toBe(ex.output);
    }
  });

  it('yaml-to-json (2-space indent, two documents)', () => {
    const ex = yamlToJsonTool.content.example!;
    expect(yamlToJson(ex.input, { indent: 2 })).toEqual({ ok: true, value: ex.output });
  });
});

describe('csv-to-json delimiter-detection table', () => {
  const detect = (text: string) => {
    const r = csvToJson(text, { header: false, inferTypes: false });
    if (!r.ok) throw new Error(r.error.message);
    return r.value.detectedDelimiter;
  };

  it('tries comma, semicolon, tab and pipe', () => {
    expect(detect('a,b\n1,2')).toBe(',');
    expect(detect('a;b\n1;2')).toBe(';');
    expect(detect('a\tb\n1\t2')).toBe('\t');
    expect(detect('a|b\n1|2')).toBe('|');
  });

  it('picks the most consistent field count', () => {
    // Commas give 3, 2 fields; semicolons give 2, 2.
    expect(detect('a,x;b\n1;2')).toBe(';');
  });

  it('breaks ties by more fields, then by the order comma, semicolon, tab, pipe', () => {
    expect(detect('a;b;c,d\n1;2;3,4')).toBe(';');
    expect(detect('a,b;c\n1,2;3')).toBe(',');
  });

  it('ignores delimiters inside quotes', () => {
    expect(detect('name;city\nAna;"Lisbon, PT"\nBo;"Porto, PT"')).toBe(';');
  });

  it('falls back to comma for a single column', () => {
    expect(detect('name\nAna\nBo')).toBe(',');
  });

  it('a chosen delimiter skips detection', () => {
    const r = csvToJson('a,b;c\n1,2;3', { header: false, inferTypes: false, delimiter: ';' });
    expect(r.ok && r.value).toEqual({
      data: [
        ['a,b', 'c'],
        ['1,2', '3'],
      ],
      detectedDelimiter: ';',
    });
  });

  it('the table lists those rules', () => {
    const rows = csvToJsonTool.content.table!.rows.map((r) => r[0]);
    expect(rows).toEqual(['Candidates', 'Winner', 'Tie', 'Quoted fields', 'Single column', 'Chosen by you']);
  });
});
