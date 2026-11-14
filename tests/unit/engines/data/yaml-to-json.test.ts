import { describe, expect, it } from 'vitest';
import { yamlToJson } from '../../../../src/engines/data/yaml-to-json';
import { formatJson } from '../../../../src/engines/data/format-json';

describe('yamlToJson', () => {
  it('converts a mapping with an indent of 2', () => {
    const r = yamlToJson('a: 1\nb: [x, y]', { indent: 2 });
    expect(r).toEqual({ ok: true, value: '{\n  "a": 1,\n  "b": [\n    "x",\n    "y"\n  ]\n}' });
  });

  it('minifies with an indent of 0', () => {
    expect(yamlToJson('a: 1\nb: [x, y]', { indent: 0 })).toEqual({ ok: true, value: '{"a":1,"b":["x","y"]}' });
  });

  it('turns several documents into an array', () => {
    const r = yamlToJson('a: 1\n---\nb: 2', { indent: 0 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(JSON.parse(r.value)).toEqual([{ a: 1 }, { b: 2 }]);
  });

  it('reports a syntax error with line and column', () => {
    const r = yamlToJson('a: [1', { indent: 2 });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(typeof r.error.line).toBe('number');
      expect(typeof r.error.column).toBe('number');
      expect(r.error.message).not.toMatch(/\n/);
    }
  });

  it('points at the right line', () => {
    const r = yamlToJson('a: 1\nb: 2\n  c: 3', { indent: 2 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.line).toBe(3);
  });

  it('writes dates as ISO strings', () => {
    expect(yamlToJson('d: 2026-11-10', { indent: 0 })).toEqual({ ok: true, value: '{"d":"2026-11-10T00:00:00.000Z"}' });
  });

  it('rejects empty input', () => {
    const r = yamlToJson('  \n', { indent: 2 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toBe('Input is empty');
  });
});

describe('formatJson', () => {
  it('pretty-prints with 2 or 4 spaces, or minifies with 0', () => {
    expect(formatJson({ a: [1] }, 0)).toBe('{"a":[1]}');
    expect(formatJson({ a: [1] }, 2)).toBe('{\n  "a": [\n    1\n  ]\n}');
    expect(formatJson({ a: 1 }, 4)).toBe('{\n    "a": 1\n}');
  });

  it('writes undefined as null instead of nothing', () => {
    expect(formatJson(undefined, 0)).toBe('null');
  });
});
